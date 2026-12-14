import assert from "node:assert/strict";
import test from "node:test";

import { dadosDoEvento } from "../backend/src/application/eventRecord.ts";

test("o registro de evento preserva todos os campos da fila de respostas da IA", () => {
  const agendadaEm = new Date("2026-12-14T18:30:00.000Z");
  const iniciadaEm = new Date("2026-12-14T18:31:00.000Z");
  const dados = dadosDoEvento({
    negocioId: "lead-1",
    agente: "CONVERSA",
    tipo: "RESPOSTA_RECEBIDA",
    texto: "Olá",
    iaRespostaEstado: "PROCESSANDO",
    iaRespostaAgendadaEm: agendadaEm,
    iaRespostaIniciadaEm: iniciadaEm,
    iaRespostaTentativas: 2,
    iaRespostaErro: "retentativa controlada",
  });

  assert.equal(dados.iaRespostaEstado, "PROCESSANDO");
  assert.equal(dados.iaRespostaAgendadaEm, agendadaEm);
  assert.equal(dados.iaRespostaIniciadaEm, iniciadaEm);
  assert.equal(dados.iaRespostaTentativas, 2);
  assert.equal(dados.iaRespostaErro, "retentativa controlada");
});
