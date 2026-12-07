/**
 * Corrige a marca fixa do modelo Bento salvo em instalações anteriores.
 * O texto original era um exemplo e precisa acompanhar o negócio da prévia.
 */
export function normalizarMarcaDeExemplo(html) {
  return html.replace(
    /(<a class="bt-marca" href="#topo">)Camila <i>Nunes<\/i>(<\/a>)/g,
    "$1{{nome}}$2",
  );
}
