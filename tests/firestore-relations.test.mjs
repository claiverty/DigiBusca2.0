import assert from "node:assert/strict";
import test from "node:test";

import { whereDaRelacao } from "../backend/src/data/firestoreRelationWhere.js";

test("relações singulares consultam pelo id estrangeiro salvo no registro", () => {
  assert.deepEqual(whereDaRelacao({ chave: "modeloId" }, { id: "previa-1", modeloId: "modelo-7" }), { id: "modelo-7" });
  assert.deepEqual(whereDaRelacao({ chave: "negocioId" }, { id: "previa-1", negocioId: "negocio-3" }), { id: "negocio-3" });
});

test("coleções relacionadas consultam pela chave estrangeira do registro pai", () => {
  assert.deepEqual(whereDaRelacao({ chave: "negocioId", varios: true }, { id: "negocio-3" }), { negocioId: "negocio-3" });
});

test("relações sem identificador não fazem uma consulta ampla", () => {
  assert.equal(whereDaRelacao({ chave: "modeloId" }, { id: "previa-1" }), null);
  assert.equal(whereDaRelacao({ chave: "negocioId", varios: true }, {}), null);
});
