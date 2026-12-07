"use client";

import type { Resultado } from "@/backend/application/result";

const ENDPOINT = "/api/acoes";
export const EVENTO_ACAO_CONCLUIDA = "digibusca:acao-concluida";

function notificarAcaoConcluida(ir?: string) {
  window.dispatchEvent(new CustomEvent(EVENTO_ACAO_CONCLUIDA, { detail: { ir } }));
}

async function enviar(nome: string, argumentos: unknown[]): Promise<{ resposta: Response; dados: unknown }> {
  const indiceFormulario = argumentos.findIndex((argumento) => argumento instanceof FormData);
  const cabecalhos = new Headers({
    Accept: "application/json",
    "x-digibusca-acao": nome,
  });
  let corpo: BodyInit;

  if (indiceFormulario >= 0) {
    const formulario = argumentos[indiceFormulario] as FormData;
    const demaisArgumentos = argumentos.filter((_, indice) => indice !== indiceFormulario);
    const campoMetadados = `__digibusca_meta_${crypto.randomUUID().replaceAll("-", "")}`;
    const formularioDeEnvio = new FormData();
    formulario.forEach((valor, chave) => {
      if (typeof valor === "string") formularioDeEnvio.append(chave, valor);
      else formularioDeEnvio.append(chave, valor, valor.name);
    });
    formularioDeEnvio.append(campoMetadados, JSON.stringify({ argumentos: demaisArgumentos, indiceFormulario }));
    cabecalhos.set("x-digibusca-meta-field", campoMetadados);
    corpo = formularioDeEnvio;
  } else {
    cabecalhos.set("Content-Type", "application/json");
    corpo = JSON.stringify({ argumentos });
  }

  const resposta = await fetch(ENDPOINT, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: cabecalhos,
    body: corpo,
  });

  const dados: unknown = await resposta.json().catch(() => null);
  return { resposta, dados };
}

function mensagemDaFalha(dados: unknown): string {
  if (dados && typeof dados === "object" && "mensagem" in dados && typeof dados.mensagem === "string") {
    return dados.mensagem;
  }
  return "Não foi possível concluir a ação. Tente novamente.";
}

function caminhoInterno(caminho: string): string {
  if (!caminho.startsWith("/") || caminho.startsWith("//") || caminho.includes("\\") || /[\u0000-\u001f\u007f]/.test(caminho)) {
    return "/";
  }
  const destino = new URL(caminho, window.location.origin);
  return destino.origin === window.location.origin ? `${destino.pathname}${destino.search}${destino.hash}` : "/";
}

/** Chama uma ação que devolve estado para Form/useActionState. */
export async function chamarAcao<T = Resultado>(nome: string, ...argumentos: unknown[]): Promise<T> {
  try {
    const { resposta, dados } = await enviar(nome, argumentos);
    if (!resposta.ok) return { ok: false, mensagem: mensagemDaFalha(dados) } as T;
    if (dados && typeof dados === "object" && "ir" in dados && typeof dados.ir === "string") {
      notificarAcaoConcluida(caminhoInterno(dados.ir));
    }
    return dados as T;
  } catch {
    return { ok: false, mensagem: "Não foi possível conectar ao servidor. Tente novamente." } as T;
  }
}

/** Chama uma ação sem navegar automaticamente quando ela devolve um destino. */
export async function chamarAcaoSemNavegar<T = Resultado>(nome: string, ...argumentos: unknown[]): Promise<T> {
  try {
    const { resposta, dados } = await enviar(nome, argumentos);
    if (!resposta.ok) return { ok: false, mensagem: mensagemDaFalha(dados) } as T;
    return dados as T;
  } catch {
    return { ok: false, mensagem: "Não foi possível conectar ao servidor. Tente novamente." } as T;
  }
}

async function executarAcaoSemRetorno(nome: string, argumentos: unknown[], atualizar: boolean): Promise<void> {
  const { resposta, dados } = await enviar(nome, argumentos);
  if (!resposta.ok) throw new Error(mensagemDaFalha(dados));

  if (dados && typeof dados === "object" && "ok" in dados && dados.ok === false) {
    throw new Error(mensagemDaFalha(dados));
  }

  if (dados && typeof dados === "object" && "ir" in dados && typeof dados.ir === "string") {
    notificarAcaoConcluida(caminhoInterno(dados.ir));
    return;
  }

  if (atualizar) notificarAcaoConcluida();
}

/** Chama uma ação sem estado e sincroniza os dados sem recarregar o documento. */
export function chamarAcaoSemRetorno(nome: string, ...argumentos: unknown[]): Promise<void> {
  return executarAcaoSemRetorno(nome, argumentos, true);
}

/** Ação que atualiza o estado local do componente e não precisa buscar a página de novo. */
export function chamarAcaoSemRetornoLocal(nome: string, ...argumentos: unknown[]): Promise<void> {
  return executarAcaoSemRetorno(nome, argumentos, false);
}
