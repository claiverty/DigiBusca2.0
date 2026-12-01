"use client";

import type { Resultado } from "@/backend/application/resultado";
import type { IdTrava } from "@/backend/application/travas";
import { chamarAcao, chamarAcaoSemRetorno } from "@/services/transporte";

export function ligarTrava(id: IdTrava, ligado: boolean): Promise<void> {
  return chamarAcaoSemRetorno("ligarTrava", id, ligado);
}

export function ajustarTrava(id: IdTrava, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("ajustarTrava", id, estado, formulario);
}

export function salvarPrecosAcao(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarPrecosAcao", estado, formulario);
}

export function restaurarPrecos(): Promise<void> {
  return chamarAcaoSemRetorno("restaurarPrecos");
}
