"use client";

import type { Resultado } from "@/backend/application/result";
import { chamarAcao } from "@/services/actionTransport";

export function gerarPixMp(token: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("gerarPixMp", token, estado, formulario);
}
