"use client";

import type { Resultado } from "@/backend/application/result";
import { chamarAcao, chamarAcaoSemRetorno } from "@/services/actionTransport";

export function criarModelo(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("criarModelo", estado, formulario);
}

export function salvarModelo(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarModelo", id, estado, formulario);
}

export function salvarTrocas(id: string, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarTrocas", id, estado, formulario);
}

export function apagarModelo(id: string): Promise<void> {
  return chamarAcaoSemRetorno("apagarModelo", id);
}

export function novoItemLista(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("novoItemLista", estado, formulario);
}

export function alternarItemLista(id: string, ativo: boolean): Promise<void> {
  return chamarAcaoSemRetorno("alternarItemLista", id, ativo);
}

export function apagarItemLista(id: string): Promise<void> {
  return chamarAcaoSemRetorno("apagarItemLista", id);
}

export function testarTexto(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("testarTexto", estado, formulario);
}

export function salvarSkillPainel(slugAtual: string | null, estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarSkillPainel", slugAtual, estado, formulario);
}

export function alternarSkill(id: string, ativa: boolean): Promise<void> {
  return chamarAcaoSemRetorno("alternarSkill", id, ativa);
}

export function apagarSkill(id: string): Promise<void> {
  return chamarAcaoSemRetorno("apagarSkill", id);
}

export function importarSkills(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("importarSkills", estado, formulario);
}

export function recarregarPasta(): Promise<Resultado> {
  return chamarAcao("recarregarPasta");
}

export function criarChave(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("criarChave", estado, formulario);
}

export function revogarChave(id: string): Promise<void> {
  return chamarAcaoSemRetorno("revogarChave", id);
}

export function salvarConta(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarConta", estado, formulario);
}

export function trocarSenha(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("trocarSenha", estado, formulario);
}

export function salvarSistema(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("salvarSistema", estado, formulario);
}

export function novoUsuario(estado: Resultado, formulario: FormData): Promise<Resultado> {
  return chamarAcao("novoUsuario", estado, formulario);
}

export function removerUsuario(id: string): Promise<void> {
  return chamarAcaoSemRetorno("removerUsuario", id);
}
