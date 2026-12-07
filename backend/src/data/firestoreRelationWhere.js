/**
 * Builds the Firestore filter for a relation.
 * Collections point to their parent through the foreign key; singular
 * relations point from the current record to the related record's id.
 */
export function whereDaRelacao(relacao, registro, filtro = {}) {
  const campo = relacao.varios ? relacao.chave : "id";
  const id = relacao.varios ? registro.id : registro[relacao.chave];
  if (id === undefined || id === null || id === "") return null;
  return { ...filtro, [campo]: id };
}
