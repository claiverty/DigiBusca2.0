import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const pausar = (ms) => new Promise((done) => setTimeout(done, ms));

function origemHttp(valor, nome) {
  if (typeof valor !== "string" || !valor.trim()) throw new Error(`${nome} está vazio.`);
  let url;
  try {
    url = new URL(valor);
  } catch {
    throw new Error(`${nome} não é uma URL válida.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error(`${nome} precisa usar HTTP ou HTTPS.`);
  return url.origin;
}

function validarTentativas(valor, nome) {
  if (!Number.isInteger(valor) || valor < 1) throw new Error(`${nome} precisa ser um inteiro positivo.`);
}

/** Aguarda a versão do Worker e confirma a saúde da API. Dependências de rede/tempo são injetáveis nos testes. */
export async function verificarPublicacao({
  versaoEsperada,
  origemPublica = "https://digibusca.digiuptech.com.br",
  origemBackend,
  idExecucao = "manual",
  fetchImpl = globalThis.fetch,
  esperar = pausar,
  tentativasVersao = 12,
  intervaloVersaoMs = 5_000,
  tentativasApi = 6,
  intervaloApiMs = 3_000,
  timeoutMs = 10_000,
}) {
  if (typeof versaoEsperada !== "string" || !versaoEsperada.trim()) throw new Error("A versão esperada está vazia.");
  if (typeof fetchImpl !== "function") throw new Error("fetch não está disponível para validar a publicação.");
  validarTentativas(tentativasVersao, "tentativasVersao");
  validarTentativas(tentativasApi, "tentativasApi");
  const site = origemHttp(origemPublica, "origemPublica");
  const backend = origemHttp(origemBackend, "origemBackend");

  let versaoConfirmada = false;
  for (let tentativa = 1; tentativa <= tentativasVersao; tentativa++) {
    try {
      const url = new URL("/_digibusca/version", site);
      url.searchParams.set("run", `${idExecucao}-${tentativa}`);
      const resposta = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      if (resposta.ok) {
        const corpo = await resposta.json();
        if (corpo?.version === versaoEsperada) {
          versaoConfirmada = true;
          break;
        }
      }
    } catch {
      // O Worker pode levar alguns segundos para propagar a versão publicada.
    }
    if (tentativa < tentativasVersao) await esperar(intervaloVersaoMs);
  }

  if (!versaoConfirmada) throw new Error("A versão esperada não apareceu no domínio público dentro do tempo limite.");

  let ultimoErro = new Error("A API não confirmou status ok.");
  for (let tentativa = 1; tentativa <= tentativasApi; tentativa++) {
    try {
      const resposta = await fetchImpl(new URL("/api/health", backend), {
        cache: "no-store",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!resposta.ok) throw new Error(`A API respondeu HTTP ${resposta.status}.`);
      const corpo = await resposta.json();
      if (corpo?.status !== "ok") throw new Error("A API não confirmou status ok.");
      return { versao: versaoEsperada, api: "ok" };
    } catch (error) {
      ultimoErro = error instanceof Error ? error : new Error(String(error));
    }
    if (tentativa < tentativasApi) await esperar(intervaloApiMs);
  }

  throw new Error(`A versão foi publicada, mas a API não ficou saudável: ${ultimoErro.message}`);
}

async function main() {
  const resultado = await verificarPublicacao({
    versaoEsperada: process.env.EXPECTED_RELEASE_VERSION,
    origemBackend: process.env.BACKEND_ORIGIN,
    idExecucao: process.env.GITHUB_RUN_ID ?? "manual",
  });
  console.log(`Publicação confirmada: ${resultado.versao}; API ${resultado.api}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
