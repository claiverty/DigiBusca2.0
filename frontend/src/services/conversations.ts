"use client";

import type { Resultado } from "@/backend/application/result";
import { chamarAcao, chamarAcaoSemRetorno } from "@/services/actionTransport";

export function sugerirComIa(negocioId: string): Promise<Resultado> {
  return chamarAcao("sugerirComIa", negocioId);
}

export function decidirRascunho(eventoId: string, acao: "enviar" | "descartar", estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("decidirRascunho", eventoId, acao, estado, formulario);
}

export function transcreverDeNovo(eventoId: string): Promise<Resultado> {
  return chamarAcao("transcreverDeNovo", eventoId);
}

export function ouvirPrevia(texto: string): Promise<Resultado> {
  return chamarAcao("ouvirPrevia", texto);
}

export function salvarIa(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarIa", estado, formulario);
}

export function enviarNaAvulsa(conversaId: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("enviarNaAvulsa", conversaId, estado, formulario);
}

export function virarNegocio(conversaId: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("virarNegocio", conversaId, estado, formulario);
}

export function apagarAvulsa(conversaId: string): Promise<void> {
  return chamarAcaoSemRetorno("apagarAvulsa", conversaId);
}

export function enviarGravacao(alvo: { negocioId?: string; conversaId?: string }, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("enviarGravacao", alvo, estado, formulario);
}

export function iaEscreveEManda(negocioId: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("iaEscreveEManda", negocioId, estado, formulario);
}

export function clonarMinhaVoz(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("clonarMinhaVoz", estado, formulario);
}
