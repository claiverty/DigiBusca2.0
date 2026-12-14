import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { Agent, FormData as UndiciFormData, fetch as undiciFetch } from "undici";

import { ipPublico } from "./safeMedia.ts";

type Endereco = { address: string; family: number };
type FalhaLogada = { liberaEm: number; suprimidas: number };

const JANELA_LOG_MS = 60_000;
const MAX_CHAVES_LOG = 256;
const falhasRecentes = new Map<string, FalhaLogada>();

function codigoDoErro(erro: unknown) {
  if (!erro || typeof erro !== "object") return undefined;
  const valor = erro as { code?: unknown; cause?: { code?: unknown } };
  const codigo = valor.code ?? valor.cause?.code;
  return typeof codigo === "string" && /^[A-Z0-9_]{1,40}$/.test(codigo) ? codigo : undefined;
}

function classeDaFalha(erro: unknown) {
  if (erro instanceof Error && erro.name === "TimeoutError") return "timeout";
  const codigo = codigoDoErro(erro);
  if (["ENOTFOUND", "EAI_AGAIN", "ENODATA", "EAI_FAIL"].includes(codigo ?? "")) return "dns";
  if (erro instanceof Error && /URL de integração|Endereço reservado|rede não permitida|precisam usar HTTPS|endereço local ou privado/i.test(erro.message)) return "bloqueio_politica";
  return "conexao";
}

/** Registra apenas o host e o tipo da falha; nunca URL completa, cabeçalhos ou corpo. */
function registrarFalha(url: URL | null, classe: string, inicio: number, detalhes: { status?: number; codigo?: string } = {}) {
  const host = url?.hostname.replace(/^\[|\]$/g, "").slice(0, 253) || "url_invalida";
  const chave = `${host}:${classe}:${detalhes.status ?? detalhes.codigo ?? ""}`;
  const agora = Date.now();
  const anterior = falhasRecentes.get(chave);
  if (anterior && agora < anterior.liberaEm) {
    anterior.suprimidas += 1;
    return;
  }

  const suprimidas = anterior?.suprimidas ?? 0;
  falhasRecentes.delete(chave);
  falhasRecentes.set(chave, { liberaEm: agora + JANELA_LOG_MS, suprimidas: 0 });
  if (falhasRecentes.size > MAX_CHAVES_LOG) {
    const maisAntiga = falhasRecentes.keys().next().value;
    if (maisAntiga) falhasRecentes.delete(maisAntiga);
  }

  console.warn(JSON.stringify({
    evento: "integracao_http_falha",
    host,
    classe,
    duracaoMs: Math.max(0, Date.now() - inicio),
    ...(detalhes.status ? { status: detalhes.status } : {}),
    ...(detalhes.codigo ? { codigo: detalhes.codigo } : {}),
    ...(suprimidas ? { falhasSuprimidas: suprimidas } : {}),
  }));
}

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
  const inicio = Date.now();
  let url: URL;
  try {
    url = new URL(valor);
  } catch (erro) {
    registrarFalha(null, "url_invalida", inicio);
    throw erro;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  let destinos: Endereco[];
  try {
    destinos = await resolverDestino(url, permitirRedePrivada);
  } catch (erro) {
    registrarFalha(url, classeDaFalha(erro), inicio, { codigo: codigoDoErro(erro) });
    throw erro;
  }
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
    // O fetch de "undici" não reconhece o FormData global do Node como multipart:
    // ele o serializa como "[object FormData]". Converte antes do envio para que
    // provedores recebam os campos e os arquivos com o boundary correto.
    let initComFormulario = init;
    const corpoFormulario = init.body as (BodyInit & { entries?: () => IterableIterator<[string, FormDataEntryValue]> }) | null | undefined;
    if (corpoFormulario && Object.prototype.toString.call(corpoFormulario) === "[object FormData]" && typeof corpoFormulario.entries === "function") {
      const formulario = new UndiciFormData();
      for (const [nome, valor] of corpoFormulario.entries()) {
        if (typeof valor === "string") formulario.append(nome, valor);
        else formulario.append(nome, valor as unknown as Blob, valor.name || "arquivo");
      }
      initComFormulario = { ...init, body: formulario as unknown as BodyInit };
    }
    const resposta = await undiciFetch(url, {
      ...initComFormulario,
      redirect: "error",
      dispatcher,
    } as Parameters<typeof undiciFetch>[1]);
    if (resposta.status === 401 || resposta.status === 403 || resposta.status === 429 || resposta.status >= 500) {
      registrarFalha(url, "provedor_http", inicio, { status: resposta.status });
    }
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
    if (!(erro instanceof Error && erro.name === "AbortError" && init.signal?.aborted)) {
      registrarFalha(url, classeDaFalha(erro), inicio, { codigo: codigoDoErro(erro) });
    }
    throw erro;
  }
}
