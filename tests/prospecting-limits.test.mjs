import assert from "node:assert/strict";
import test from "node:test";

import { limiteProspeccoesAtingido } from "../backend/src/domain/prospectingLimits.ts";

test("limite diário conta contatos únicos que já receberam a primeira abordagem", () => {
  assert.equal(limiteProspeccoesAtingido(19, { ligado: true, valor: 20 }), false);
  assert.equal(limiteProspeccoesAtingido(20, { ligado: true, valor: 20 }), true);
  assert.equal(limiteProspeccoesAtingido(100, { ligado: false, valor: 20 }), false);
});
