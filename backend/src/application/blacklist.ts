import { checarItensListaNegra, limparItensListaNegra } from "@/backend/domain/blacklistRules";
import { db } from "@/backend/data/database";

export { LISTA_INICIAL } from "@/backend/domain/blacklistRules";
export type { Violacao } from "@/backend/domain/blacklistRules";

async function itensAtivos() {
  return db.itemListaNegra.findMany({ where: { ativo: true } });
}

export async function checarTexto(texto: string) {
  const itens = await itensAtivos();
  return {
    ...checarItensListaNegra(texto, itens),
    regras: itens.filter((item) => item.tipo === "REGRA").map((item) => item.termo),
  };
}

/** Troca o que tem substituição sugerida; o resto continua apontado. */
export async function limparTexto(texto: string) {
  const itens = await itensAtivos();
  return {
    ...limparItensListaNegra(texto, itens),
    regras: itens.filter((item) => item.tipo === "REGRA").map((item) => item.termo),
  };
}
