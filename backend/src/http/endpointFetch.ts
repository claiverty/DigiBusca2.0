import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

import { ipPublico } from "./safeMedia.ts";

type Endereco = { address: string; family: number };

function ipPrivadoPermitido(ip: string) {
  const versao = isIP(ip);
  if (versao === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (versao !== 6) return false;
  const normalizado = ip.toLowerCase().split("%")[0];
  if (normalizado === "::1") return true;
  const primeiroGrupo = Number.parseInt(normalizado.split(":")[0] || "0", 16);
  return primeiroGrupo >= 0xfc00 && primeiroGrupo <= 0xfdff;
}

function hostBloqueado(host: string) {
  const normalizado = host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  return normalizado === "metadata.google.internal" || normalizado === "169.254.169.254" ||
    normalizado.startsWith("169.254.") || normalizado === "fd00:ec2::254";
}

function enderecoPermitido(endereco: Endereco, permitirRedePrivada: boolean) {
  return ipPublico(endereco.address) || (permitirRedePrivada && ipPrivadoPermitido(endereco.address));
}

/** Resolve e valida todos os IPs para evitar DNS rebinding entre validação e conexão. */
export async function resolverDestino(url: URL, permitirRedePrivada = false): Promise<Endereco[]> {
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    throw new Error("URL de integração precisa usar HTTP/HTTPS sem credenciais embutidas.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host || hostBloqueado(host)) throw new Error("Endereço reservado não permitido.");

  const familia = isIP(host);
  const destinos = familia
    ? [{ address: host, family: familia }]
    : await lookup(host, { all: true, verbatim: true });
  if (!destinos.length || destinos.some((endereco) => !enderecoPermitido(endereco, permitirRedePrivada))) {
    throw new Error("O endereço de integração aponta para uma rede não permitida.");
  }
  if (url.protocol === "http:" && destinos.some((endereco) => ipPublico(endereco.address))) {
    throw new Error("Integrações em endereços públicos precisam usar HTTPS.");
  }
  return destinos;
}

/** Valida uma URL antes de salvá-la na configuração. */
export async function validarUrlIntegracao(valor: string, permitirRedePrivada = false) {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new Error("URL de integração inválida.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!permitirRedePrivada && (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || (isIP(host) !== 0 && !ipPublico(host)))) {
    throw new Error("Provedor externo não aceita endereço local ou privado.");
  }
  await resolverDestino(url, permitirRedePrivada);
}

/** Faz a chamada com DNS fixado no IP validado e sem seguir redirecionamentos. */
export async function fetchIntegracao(
  valor: string | URL,
  init: RequestInit = {},
  permitirRedePrivada = false,
): Promise<Response> {
  const url = new URL(valor);
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const destinos = await resolverDestino(url, permitirRedePrivada);
  const dispatcher = new Agent({
    connect: {
      lookup(hostname, options, callback) {
        if (hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "") !== host) {
          callback(new Error("O destino da conexão não corresponde à URL validada."), "", 0);
          return;
        }
        const disponiveis = options.family ? destinos.filter((destino) => destino.family === options.family) : destinos;
        if (!disponiveis.length) {
          callback(new Error("Não há endereço validado para esta família de rede."), "", 0);
          return;
        }
        if (options.all) callback(null, disponiveis);
        else callback(null, disponiveis[0].address, disponiveis[0].family);
      },
    },
  });

  const fechar = () => dispatcher.close().catch(() => {});
  try {
    const resposta = await undiciFetch(url, {
      ...init,
      redirect: "error",
      dispatcher,
    } as Parameters<typeof undiciFetch>[1]);
    if (!resposta.body) {
      await fechar();
      return resposta as unknown as Response;
    }

    const leitor = resposta.body.getReader();
    const corpo = new ReadableStream<Uint8Array>({
      async pull(controlador) {
        try {
          const parte = await leitor.read();
          if (parte.done) {
            controlador.close();
            await fechar();
          } else controlador.enqueue(parte.value);
        } catch (erro) {
          controlador.error(erro);
          await fechar();
        }
      },
      async cancel(motivo) {
        await leitor.cancel(motivo);
        await fechar();
      },
    });
    return new Response(corpo, {
      status: resposta.status,
      statusText: resposta.statusText,
      headers: Object.fromEntries(resposta.headers),
    });
  } catch (erro) {
    await fechar();
    throw erro;
  }
}
