import type { Evento } from "../domain/models.js";

export type EntradaEvento = Pick<Evento, "negocioId" | "agente" | "tipo" | "texto"> &
  Partial<Omit<Evento, "id" | "negocioId" | "agente" | "tipo" | "texto" | "negocio">>;

/** Monta o registro completo, incluindo o estado persistente da fila da IA. */
export function dadosDoEvento(e: EntradaEvento): Partial<Evento> & Record<string, unknown> {
  return {
    negocioId: e.negocioId,
    agente: e.agente,
    agenteNome: e.agenteNome ?? null,
    tipo: e.tipo,
    texto: e.texto.slice(0, 4000),
    externoId: e.externoId ?? null,
    porAgente: e.porAgente ?? false,
    automatica: e.automatica ?? false,
    midia: e.midia ?? null,
    midiaArquivo: e.midiaArquivo ?? null,
    transcricao: e.transcricao?.slice(0, 8000) ?? null,
    porIa: e.porIa ?? false,
    tokens: e.tokens ?? null,
    lidaEm: e.lidaEm ?? null,
    iaRespostaEstado: e.iaRespostaEstado ?? null,
    iaRespostaAgendadaEm: e.iaRespostaAgendadaEm ?? null,
    iaRespostaIniciadaEm: e.iaRespostaIniciadaEm ?? null,
    iaRespostaTentativas: e.iaRespostaTentativas ?? 0,
    iaRespostaErro: e.iaRespostaErro ?? null,
    ...(e.criadoEm ? { criadoEm: e.criadoEm } : {}),
  };
}
