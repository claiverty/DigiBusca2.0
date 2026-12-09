/** Retorna true quando a fila já iniciou o número máximo de contatos no dia. */
export function limiteProspeccoesAtingido(
  enviadosHoje: number,
  limite: { ligado: boolean; valor: number },
): boolean {
  return limite.ligado && enviadosHoje >= limite.valor;
}
