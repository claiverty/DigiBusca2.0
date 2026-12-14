import assert from "node:assert/strict";
import test from "node:test";

import {
  LISTA_INICIAL,
  checarItensListaNegra,
  limparItensListaNegra,
} from "../backend/src/domain/blacklistRules.ts";

const pontoEVirgula = LISTA_INICIAL.find((item) => item.termo === ";");

test("a lista negra troca ponto e vírgula por vírgula mesmo colado ao texto", () => {
  assert.ok(pontoEVirgula);
  assert.equal(pontoEVirgula.tipo, "FRASE");
  assert.equal(pontoEVirgula.substituicao, ",");

  for (const texto of ["Oi;tudo bem?", "Oi ; tudo bem?", "Tudo bem;"]) {
    const resultado = checarItensListaNegra(texto, [pontoEVirgula]);
    assert.equal(resultado.ok, false, texto);
    assert.equal(resultado.violacoes[0]?.trecho, ";", texto);
  }

  const limpo = limparItensListaNegra("Oi;tudo;bem?", [pontoEVirgula]);
  assert.equal(limpo.texto, "Oi,tudo,bem?");
  assert.equal(limpo.ok, true);
});

test("a lista negra mantém limites de palavra e substituições com acento", () => {
  const alavancar = LISTA_INICIAL.find((item) => item.termo === "alavancar");
  assert.ok(alavancar);

  assert.equal(checarItensListaNegra("Quero alavancar vendas", [alavancar]).ok, false);
  assert.equal(checarItensListaNegra("Minhaalavancar", [alavancar]).ok, true);
  assert.equal(limparItensListaNegra("Quero alavancar vendas", [alavancar]).texto, "Quero aumentar vendas");
});
