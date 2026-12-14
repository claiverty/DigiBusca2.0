import assert from "node:assert/strict";
import test from "node:test";

import { lerDecisao, mensagensDaDecisao } from "../backend/src/domain/aiDecision.ts";

test("mantém compatibilidade com respostas de um balão", () => {
  const decisao = lerDecisao('{"acao":"responder","mensagem":"Oi, tudo bem?"}');
  assert.deepEqual(decisao, { acao: "responder", mensagem: "Oi, tudo bem?" });
  assert.deepEqual(mensagensDaDecisao(decisao), ["Oi, tudo bem?"]);
});

test("aceita até quatro balões curtos e completos", () => {
  const decisao = lerDecisao('{"acao":"responder","mensagens":["Oi, tudo bem?","Queria explicar rapidinho o motivo do contato.","A gente trabalha com presença digital e sistemas.","Você teria interesse em conversar sobre isso?"]}');
  assert.deepEqual(decisao, {
    acao: "responder",
    mensagens: ["Oi, tudo bem?", "Queria explicar rapidinho o motivo do contato.", "A gente trabalha com presença digital e sistemas.", "Você teria interesse em conversar sobre isso?"],
  });
  assert.deepEqual(mensagensDaDecisao(decisao), ["Oi, tudo bem?", "Queria explicar rapidinho o motivo do contato.", "A gente trabalha com presença digital e sistemas.", "Você teria interesse em conversar sobre isso?"]);
  assert.deepEqual(mensagensDaDecisao(decisao, 1), ["Oi, tudo bem?"]);
});

test("rejeita formatos que poderiam disparar mais de quatro envios", () => {
  assert.equal(lerDecisao('{"acao":"responder","mensagens":["um","dois","três","quatro","cinco"]}'), null);
  assert.equal(lerDecisao('{"acao":"responder","mensagens":[]}'), null);
  assert.equal(lerDecisao("não é json"), null);
});

test("limpa balões vazios, limita o tamanho e respeita zero envios", () => {
  const decisao = lerDecisao(JSON.stringify({ acao: "responder", mensagens: ["  Oi  ", "   ", "x".repeat(1600)] }));
  const mensagens = mensagensDaDecisao(decisao);
  assert.deepEqual(mensagens, ["Oi", "x".repeat(1500)]);
  assert.deepEqual(mensagensDaDecisao(decisao, 0), []);
});
