import assert from "node:assert/strict";
import test from "node:test";

import { normalizarMarcaDeExemplo } from "../backend/src/application/previewTemplateCompatibility.js";

test("a marca de exemplo do Bento usa o nome atual sem alterar outros textos", () => {
  const html = '<a class="bt-marca" href="#topo">Camila <i>Nunes</i></a><p>Camila Nunes é nutricionista.</p>';

  assert.equal(
    normalizarMarcaDeExemplo(html),
    '<a class="bt-marca" href="#topo">{{nome}}</a><p>Camila Nunes é nutricionista.</p>',
  );
});

test("modelos Bento que já usam variável continuam iguais", () => {
  const html = '<a class="bt-marca" href="#topo">{{nome}}</a>';
  assert.equal(normalizarMarcaDeExemplo(html), html);
});
