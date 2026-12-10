import assert from "node:assert/strict";
import test from "node:test";

import { criarRotacaoSaudacoes, estadoDaProspeccao, fluxoDaConversa, saudacaoInicial } from "../backend/src/application/prospectingRules.js";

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
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, naoContatar: true }), "nao_contatar");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, conversaPausada: true }), "conversa_pausada");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, whatsapp: null }), "sem_whatsapp");
  assert.equal(estadoDaProspeccao({ ...leadEncontrado, semWhatsapp: true }), "sem_whatsapp");
});

test("o processador da fila só envia leads validados", () => {
  assert.equal(estadoDaProspeccao(leadEncontrado, "VALIDADO"), "fora_da_etapa");
  const validado = { ...leadEncontrado, etapa: "VALIDADO" };
  assert.equal(estadoDaProspeccao(validado), "fora_da_etapa");
  assert.equal(estadoDaProspeccao(validado, "VALIDADO"), "liberada");
  assert.equal(estadoDaProspeccao({ ...validado, prospeccaoEmAndamento: true }, "VALIDADO"), "em_andamento");
});

test("seleciona o fluxo por quem iniciou a conversa", () => {
  assert.equal(fluxoDaConversa(true), "prospeccao");
  assert.equal(fluxoDaConversa(false), "receptivo");
  assert.equal(fluxoDaConversa(), "receptivo");
});

test("a primeira mensagem contém só a saudação e acompanha o horário do negócio", () => {
  const fuso = "America/Sao_Paulo";
  const tarde = new Date("2026-12-07T15:00:00Z");
  assert.equal(saudacaoInicial(new Date("2026-12-07T14:59:00Z"), fuso, () => 0), "Oi, bom dia");
  assert.equal(saudacaoInicial(tarde, fuso, () => 0), "Oi, boa tarde");
  assert.equal(saudacaoInicial(tarde, fuso, () => 0.4), "Oi, tudo bem?");
  assert.equal(saudacaoInicial(tarde, fuso, () => 0.66), "Olá, boa tarde");
  assert.equal(saudacaoInicial(new Date("2026-12-07T21:00:00Z"), fuso, () => 0), "Oi, boa noite");
});

test("a prospecção percorre as saudações sem repetir até fechar a volta", () => {
  const fuso = "America/Sao_Paulo";
  const tarde = new Date("2026-12-07T15:00:00Z");
  const proxima = criarRotacaoSaudacoes(() => 0);
  const primeiraVolta = Array.from({ length: 9 }, () => proxima(tarde, fuso));
  assert.equal(new Set(primeiraVolta).size, 9);
  assert.ok(primeiraVolta.every((frase) => !frase.includes("!")));
  assert.notEqual(proxima(tarde, fuso), primeiraVolta.at(-1));
});
