export type DecisaoIa =
  | { acao: "responder"; mensagem?: string; mensagens?: string[] }
  | { acao: "aguardar" | "humano"; nota?: string };

/** Aceita o formato antigo e até quatro balões separados, sem permitir envio em lote. */
export function lerDecisao(texto: string): DecisaoIa | null {
  const bruto = texto.trim();
  const candidato = bruto.startsWith("{") ? bruto : (bruto.match(/\{[\s\S]*\}/)?.[0] ?? "");
  if (!candidato) return null;

  try {
    const decisao = JSON.parse(candidato) as Record<string, unknown>;
    if (decisao.acao === "responder") {
      if (typeof decisao.mensagem === "string") return { acao: "responder", mensagem: decisao.mensagem };
      if (Array.isArray(decisao.mensagens) && decisao.mensagens.length > 0 && decisao.mensagens.length <= 4 && decisao.mensagens.every((mensagem) => typeof mensagem === "string")) {
        return { acao: "responder", mensagens: decisao.mensagens as string[] };
      }
      return null;
    }
    if ((decisao.acao === "aguardar" || decisao.acao === "humano") && (decisao.nota === undefined || typeof decisao.nota === "string")) {
      return { acao: decisao.acao, nota: decisao.nota ?? "" };
    }
    return null;
  } catch {
    return null;
  }
}

export function mensagensDaDecisao(decisao: Extract<DecisaoIa, { acao: "responder" }>, maximo = 4): string[] {
  const mensagens = (decisao.mensagens ?? (decisao.mensagem ? [decisao.mensagem] : []))
    .map((mensagem) => mensagem.trim().slice(0, 1500))
    .filter(Boolean);
  const limite = Number.isFinite(maximo) ? Math.max(0, Math.min(4, Math.floor(maximo))) : 4;
  return mensagens.slice(0, limite);
}
