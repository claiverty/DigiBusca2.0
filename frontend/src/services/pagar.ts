"use client";

import type { Resultado } from "@/backend/application/resultado";
import { chamarAcao } from "@/services/transporte";

export function gerarPixMp(token: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("gerarPixMp", token, estado, formulario);
}
