import { lookup } from "node:dns/promises";
import https from "node:https";
import { isIP } from "node:net";

const LIMITE_AUDIO = 25 * 1024 * 1024;

export function ipPublico(ip: string): boolean {
  const versao = isIP(ip);
  if (versao === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  if (versao !== 6) return false;

  const partes = ip.toLowerCase().split("%")[0].split("::");
  const esquerda = partes[0] ? partes[0].split(":") : [];
  const direita = partes[1] ? partes[1].split(":") : [];
  const zeros = Math.max(0, 8 - esquerda.length - direita.length);
  const grupos = [...esquerda, ...Array(zeros).fill("0"), ...direita].map((parte) => Number.parseInt(parte || "0", 16));
  if (grupos.length !== 8) return false;
  const primeiro = grupos[0];
  const segundo = grupos[1];
  return primeiro >= 0x2000 && primeiro <= 0x3fff &&
    !(primeiro === 0x2001 && (segundo <= 0x01ff || segundo === 0x0db8)) &&
    primeiro !== 0x2002 &&
    !(primeiro === 0x3fff && segundo <= 0x0fff);
}

export function validarUrlAudio(valor: string): URL {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new Error("Endereço de áudio inválido.");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
    isIP(host) !== 0 || !host.includes(".") ||
    ["localhost", "local", "internal", "test", "invalid"].some((sufixo) => host === sufixo || host.endsWith(`.${sufixo}`))
  ) throw new Error("Endereço de áudio não permitido.");
  return url;
}

/** Busca apenas hosts públicos em HTTPS, sem redirecionamento e com limite de memória. */
export async function baixarAudioPublico(valor: string): Promise<Buffer> {
  const url = validarUrlAudio(valor);
  const destinos = await lookup(url.hostname, { all: true, verbatim: true });
  if (!destinos.length || destinos.some(({ address }) => !ipPublico(address))) {
    throw new Error("O endereço de áudio aponta para uma rede não pública.");
  }
  const destino = destinos[0];

  return new Promise<Buffer>((resolve, reject) => {
    let total = 0;
    const partes: Buffer[] = [];
    const pedido = https.get(url, {
      headers: { "accept-encoding": "identity" },
      lookup(_host, opcoes, callback) {
        if (opcoes.all) callback(null, destinos);
        else callback(null, destino.address, destino.family);
      },
    }, (resposta) => {
      const status = resposta.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        resposta.destroy();
        reject(new Error("Redirecionamento de áudio não permitido."));
        return;
      }
      if (status < 200 || status >= 300) {
        resposta.destroy();
        reject(new Error(`Z-API: áudio indisponível (${status})`));
        return;
      }
      const informado = Number(resposta.headers["content-length"] ?? 0);
      if (informado > LIMITE_AUDIO) {
        resposta.destroy();
        pedido.destroy();
        reject(new Error("O áudio excede o tamanho permitido."));
        return;
      }
      resposta.on("data", (parte: Buffer) => {
        total += parte.length;
        if (total > LIMITE_AUDIO) {
          resposta.destroy(new Error("O áudio excede o tamanho permitido."));
          pedido.destroy();
          return;
        }
        partes.push(parte);
      });
      resposta.on("end", () => resolve(Buffer.concat(partes, total)));
      resposta.on("error", reject);
    });
    pedido.setTimeout(30_000, () => pedido.destroy(new Error("Tempo limite ao baixar o áudio.")));
    pedido.on("error", reject);
  });
}
