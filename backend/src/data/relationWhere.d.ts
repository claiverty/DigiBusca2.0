export type RelacaoDados = { chave: string; varios?: boolean };

export declare function whereDaRelacao(
  relacao: RelacaoDados,
  registro: Record<string, unknown>,
  filtro?: Record<string, unknown>,
): Record<string, unknown> | null;
