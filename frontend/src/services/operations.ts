"use client";

import type { Resultado } from "@/backend/application/result";
import type { ResultadoBusca } from "@/backend/application/operationActions";
import type { Lugar } from "@/backend/integrations/search";
import { lerNdjson } from "@/backend/integrations/ndjson";
import { chamarAcao, chamarAcaoSemRetorno, chamarAcaoSemRetornoLocal } from "@/services/actionTransport";

export type BuscaProgressivaEvento =
  | { tipo: "status"; mensagem: string }
  | { tipo: "lead"; lugar: Lugar & { jaTem: boolean; negocioId: string | null }; encontrados: number; alvo: number; candidatosVerificados: number }
  | { tipo: "progresso"; encontrados: number; alvo: number; candidatosVerificados: number }
  | { tipo: "fim"; lugaresEncontrados: number; parcial: boolean; candidatosVerificados: number; motivoParcial?: string };

export async function buscarNoGoogleMapsProgressivo(
  formulario: FormData,
  aoEvento: (evento: BuscaProgressivaEvento) => void,
  signal?: AbortSignal,
): Promise<void> {
  const modo = String(formulario.get("modo") ?? "tipo");
  const termo = String(formulario.get("termo") ?? "").trim();
  const cidade = String(formulario.get("cidade") ?? "").trim();
  const corpo = {
    ...(modo === "nome" ? { nome: termo } : { tipo: termo }),
    cidade,
    limite: Math.min(20, Math.max(1, Number(formulario.get("limite")) || 5)),
    semSite: modo !== "nome" && formulario.get("semSite") === "1",
  };
  const resposta = await fetch("/api/v1/busca", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { accept: "application/x-ndjson", "content-type": "application/json" },
    body: JSON.stringify(corpo),
    signal,
  });

  if (!resposta.ok) {
    const dados = await resposta.json().catch(() => null) as { mensagem?: string } | null;
    throw new Error(dados?.mensagem ?? "Não foi possível iniciar a busca. Tente novamente.");
  }
  if (!resposta.body) throw new Error("A busca terminou sem enviar os resultados.");

  let terminou = false;
  try {
    await lerNdjson<Record<string, unknown>>(resposta.body, (evento) => {
    if (evento.tipo === "erro") throw new Error(typeof evento.mensagem === "string" ? evento.mensagem : "A busca foi interrompida. Tente novamente.");
    if (evento.tipo === "fim") terminou = true;
    aoEvento(evento as BuscaProgressivaEvento);
    });
  } catch (erro) {
    if (erro instanceof SyntaxError) throw new Error("A busca enviou um resultado inválido.");
    throw erro;
  }
  if (!terminou) throw new Error("A conexão foi encerrada antes da busca terminar. Os leads que já chegaram continuam na tela.");
}

export function buscarNoGoogleMaps(estado: ResultadoBusca, formulario: FormData): Promise<ResultadoBusca> {
  return chamarAcao<ResultadoBusca>("buscarNoGoogleMaps", estado, formulario);
}

export function adicionarLugar(lugar: Lugar, cidade: string): Promise<Resultado> {
  return chamarAcao("adicionarLugar", lugar, cidade);
}

export function novoNegocio(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("novoNegocio", estado, formulario);
}

export function editarNegocio(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("editarNegocio", id, estado, formulario);
}

export function mudarEtapa(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("mudarEtapa", id, estado, formulario);
}

export function moverCartao(id: string, etapa: string): Promise<void> {
  return chamarAcaoSemRetornoLocal("moverCartao", id, etapa);
}

export function iniciarProspeccao(id: string): Promise<void> {
  return chamarAcaoSemRetorno("iniciarProspeccao", id);
}

export function liberarProspeccao(id: string): Promise<void> {
  return chamarAcaoSemRetorno("liberarProspeccao", id);
}

export function anotar(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("anotar", id, estado, formulario);
}

export function pausarConversa(id: string, pausar: boolean): Promise<void> {
  return chamarAcaoSemRetorno("pausarConversa", id, pausar);
}

export function pausarConversaAvulsa(id: string, pausar: boolean): Promise<void> {
  return chamarAcaoSemRetorno("pausarConversaAvulsa", id, pausar);
}

export function autorizarNovoContato(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("autorizarNovoContato", id, estado, formulario);
}

export function apagarNegocio(id: string): Promise<void> {
  return chamarAcaoSemRetorno("apagarNegocio", id);
}

export function enviarDoPainel(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("enviarDoPainel", id, estado, formulario);
}

export function salvarTravas(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarTravas", estado, formulario);
}

export function conectarWhatsapp(): Promise<Resultado> {
  return chamarAcao("conectarWhatsapp");
}

export function desconectarWhatsapp(): Promise<void> {
  return chamarAcaoSemRetorno("desconectarWhatsapp");
}

export function criarPrevia(negocioId: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("criarPrevia", negocioId, estado, formulario);
}

export function statusPrevia(id: string, status: string): Promise<void> {
  return chamarAcaoSemRetorno("statusPrevia", id, status);
}

export function novaCobranca(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("novaCobranca", estado, formulario);
}

export function reenviarLinkCobranca(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("reenviarLinkCobranca", id, estado, formulario);
}

export function marcarPaga(id: string): Promise<void> {
  return chamarAcaoSemRetorno("marcarPaga", id);
}

export function cancelarCobranca(id: string): Promise<void> {
  return chamarAcaoSemRetorno("cancelarCobranca", id);
}

export function apagarCobranca(id: string): Promise<void> {
  return chamarAcaoSemRetorno("apagarCobranca", id);
}
