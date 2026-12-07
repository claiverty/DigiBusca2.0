"use client";

import type { Resultado } from "@/backend/application/result";
import type { ResultadoBusca } from "@/backend/application/operationActions";
import type { Lugar } from "@/backend/integrations/search";
import { chamarAcao, chamarAcaoSemRetorno, chamarAcaoSemRetornoLocal } from "@/services/actionTransport";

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
