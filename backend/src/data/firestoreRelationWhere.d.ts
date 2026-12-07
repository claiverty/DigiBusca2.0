export type RelacaoFirestore = { chave: string; varios?: boolean };

export declare function whereDaRelacao(
  relacao: RelacaoFirestore,
  registro: Record<string, unknown>,
  filtro?: Record<string, unknown>,
): Record<string, unknown> | null;
