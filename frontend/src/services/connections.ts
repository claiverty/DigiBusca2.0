"use client";

import type { Resultado } from "@/backend/application/result";
import { chamarAcao, chamarAcaoSemRetorno } from "@/services/actionTransport";

export function salvarConexao(grupo: string, provedor: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarConexao", grupo, provedor, estado, formulario);
}

export function testarConexao(grupo: string, provedor: string): Promise<Resultado> {
  return chamarAcao("testarConexao", grupo, provedor);
}

export function ativarConexao(grupo: string, provedor: string): Promise<void> {
  return chamarAcaoSemRetorno("ativarConexao", grupo, provedor);
}

export function removerConexao(grupo: string, provedor: string): Promise<void> {
  return chamarAcaoSemRetorno("removerConexao", grupo, provedor);
}
