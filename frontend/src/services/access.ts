"use client";

import type { Resultado } from "@/backend/application/result";
import { chamarAcao, chamarAcaoSemRetorno } from "@/services/actionTransport";

export function instalar(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("instalar", estado, formulario);
}

export function entrar(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("entrar", estado, formulario);
}

export function pedirNovaSenha(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("pedirNovaSenha", estado, formulario);
}

export function redefinirSenha(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("redefinirSenha", estado, formulario);
}

export function sair(): Promise<void> {
  return chamarAcaoSemRetorno("sair");
}
