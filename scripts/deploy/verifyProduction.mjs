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

async function consultarComTentativas({
  criarUrl,
  validarCorpo,
  mensagemHttp,
  tentativas,
  intervaloMs,
  timeoutMs,
  fetchImpl,
  esperar,
  headers,
}) {
  let ultimoErro = new Error("A resposta não confirmou o estado esperado.");

  for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
    try {
      const resposta = await fetchImpl(criarUrl(tentativa), {
        cache: "no-store",
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!resposta.ok) throw new Error(mensagemHttp(resposta.status));

      const corpo = await resposta.json();
      const erro = validarCorpo(corpo);
      if (!erro) return { ok: true, tentativas: tentativa };
      throw new Error(erro);
    } catch (error) {
      ultimoErro = error instanceof Error ? error : new Error(String(error));
    }

    if (tentativa < tentativas) await esperar(intervaloMs);
  }

  return { ok: false, tentativas, erro: ultimoErro };
}

/** Confirma em paralelo a versão do Worker e a rota pública até um limite curto. */
export async function verificarPublicacao({
  versaoEsperada,
  origemPublica = "https://digibusca.digiuptech.com.br",
  idExecucao = "manual",
  fetchImpl = globalThis.fetch,
  esperar = pausar,
  tentativasVersao = 10,
  intervaloVersaoMs = 3_000,
  tentativasApi = 5,
  intervaloApiMs = 2_000,
  timeoutMs = 5_000,
}) {
  if (typeof versaoEsperada !== "string" || !versaoEsperada.trim()) throw new Error("A versão esperada está vazia.");
  if (typeof fetchImpl !== "function") throw new Error("fetch não está disponível para validar a publicação.");
  validarTentativas(tentativasVersao, "tentativasVersao");
  validarTentativas(tentativasApi, "tentativasApi");
  const site = origemHttp(origemPublica, "origemPublica");

  const [versao, api] = await Promise.all([
    consultarComTentativas({
      criarUrl: (tentativa) => {
        const url = new URL("/_digibusca/version", site);
        url.searchParams.set("run", `${idExecucao}-${tentativa}`);
        return url;
      },
      validarCorpo: (corpo) => corpo?.version === versaoEsperada
        ? null
        : `O Worker ainda serve a versão ${corpo?.version || "desconhecida"}.`,
      mensagemHttp: (status) => `O endpoint da versão respondeu HTTP ${status}.`,
      tentativas: tentativasVersao,
      intervaloMs: intervaloVersaoMs,
      timeoutMs,
      fetchImpl,
      esperar,
    }),
    consultarComTentativas({
      criarUrl: () => new URL("/api/health", site),
      validarCorpo: (corpo) => corpo?.status === "ok" ? null : "A API pública não confirmou status ok.",
      mensagemHttp: (status) => `A API pública respondeu HTTP ${status}.`,
      tentativas: tentativasApi,
      intervaloMs: intervaloApiMs,
      timeoutMs,
      fetchImpl,
      esperar,
      headers: { accept: "application/json" },
    }),
  ]);

  if (!versao.ok) {
    throw new Error(`A versão esperada não apareceu no domínio público após ${versao.tentativas} tentativas: ${versao.erro.message}`);
  }
  if (!api.ok) {
    throw new Error(`A rota pública da API não ficou saudável após ${api.tentativas} tentativas: ${api.erro.message}`);
  }

  return {
    versao: versaoEsperada,
    api: "ok",
    tentativas: { versao: versao.tentativas, api: api.tentativas },
  };
}

async function main() {
  const inicio = Date.now();
  try {
    const resultado = await verificarPublicacao({
      versaoEsperada: process.env.EXPECTED_RELEASE_VERSION,
      idExecucao: process.env.GITHUB_RUN_ID ?? "manual",
    });
    const tempo = ((Date.now() - inicio) / 1_000).toFixed(1);
    console.log(`Publicação confirmada: ${resultado.versao}; API ${resultado.api}; ${tempo}s; tentativas Worker/API ${resultado.tentativas.versao}/${resultado.tentativas.api}.`);
  } catch (error) {
    const tempo = ((Date.now() - inicio) / 1_000).toFixed(1);
    console.error(`Checagem falhou após ${tempo}s: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
