import assert from "node:assert/strict";
import test from "node:test";

import { respostaAutomatica } from "../backend/src/domain/conversationRules.ts";

test("uma resposta humana curta não é ignorada só por chegar rápido", () => {
  assert.equal(respostaAutomatica("Oi, consigo falar agora"), false);
  assert.equal(respostaAutomatica("Oi, tudo bem? Aqui é a recepção"), false);
});

test("respostas automáticas identificadas pelo conteúdo continuam filtradas", () => {
  assert.equal(respostaAutomatica("Recebemos sua mensagem. Responderemos em breve."), true);
  assert.equal(respostaAutomatica("Atendimento automático. Digite 1 para continuar."), true);
});
