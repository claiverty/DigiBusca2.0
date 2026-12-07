import assert from "node:assert/strict";
import test from "node:test";

import { estadoDaProspeccao } from "../backend/src/application/prospectingRules.js";

const leadEncontrado = { etapa: "ENCONTRADO", whatsapp: "+5511999999999" };

test("permite iniciar a primeira prospecção de um lead encontrado com WhatsApp", () => {
  assert.equal(estadoDaProspeccao(leadEncontrado), "liberada");
});

test("não permite enviar de novo enquanto a IA prepara a mensagem", () => {
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, prospeccaoEmAndamento: true }), "em_andamento");
});

test("não permite reiniciar um contato já iniciado ou enviado", () => {
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, prospeccaoIniciadaEm: new Date() }), "ja_iniciada");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, contatadoEm: new Date() }), "ja_iniciada");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, mensagemEnviada: true }), "ja_iniciada");
});

test("exige etapa Encontrado, conversa liberada e WhatsApp válido", () => {
  assert.equal(estadoDaProspeccao(null), "nao_encontrado");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, etapa: "CONTATADO" }), "fora_da_etapa");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, conversaPausada: true }), "conversa_pausada");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, whatsapp: null }), "sem_whatsapp");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, semWhatsapp: true }), "sem_whatsapp");
});
