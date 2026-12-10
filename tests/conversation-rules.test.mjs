import assert from "node:assert/strict";
import test from "node:test";

import {
  respostaAutomatica,
  respostaAutomaticaRepetidaJaRespondida,
  classificarRecusa,
  mensagemAgradecimentoRecusa,
  pedidoExplicito,
} from "../backend/src/domain/conversationRules.ts";

test("separa recusa comercial de pedido para não receber mais mensagens", () => {
  const recusa = "Olá Christian, obrigado pelo contato. No momento não temos interesse em serviços de construção de site.";
  assert.equal(classificarRecusa(recusa), "sem_interesse");
  assert.equal(pedidoExplicito(recusa), null);
  assert.equal(classificarRecusa("Não quero contratar agora"), "sem_interesse");
  assert.equal(classificarRecusa("Obrigada, não estamos precisando desse serviço atualmente!"), "sem_interesse");
  assert.equal(classificarRecusa("Sem interesse, obrigado"), "sem_interesse");
  assert.equal(classificarRecusa("Não quero"), "sem_interesse");
  assert.equal(classificarRecusa("Não quero falar com uma pessoa"), null);
  assert.equal(classificarRecusa("Não temos interesse agora, pode me chamar no mês que vem"), "retomar");
  assert.equal(classificarRecusa("Agora não, talvez mais pra frente"), "retomar");
  assert.equal(classificarRecusa("Talvez mais pra frente"), "retomar");
  assert.equal(mensagemAgradecimentoRecusa("sem_interesse"), "Tudo bem, obrigado por responder. Agradeço pela atenção e não vou insistir.");
  assert.equal(mensagemAgradecimentoRecusa("nao_contatar"), null);
  assert.equal(mensagemAgradecimentoRecusa("retomar"), null);
  assert.equal(mensagemAgradecimentoRecusa(null), null);
});

test("pedido explícito para parar fica bloqueado, sem confundir recusa comercial", () => {
  for (const frase of [
    "Não me mande mais mensagens",
    "Por favor, pare de me enviar mensagens",
    "Remova meu número da lista",
    "Não quero receber mais contato",
  ]) {
    assert.equal(classificarRecusa(frase), "nao_contatar", frase);
    assert.equal(pedidoExplicito(frase), "parar", frase);
  }
  assert.equal(classificarRecusa("Não quero mais contato"), "nao_contatar");
  assert.equal(classificarRecusa("Não temos interesse em receber novas mensagens"), "nao_contatar");
  assert.equal(pedidoExplicito("Não quero"), null);
  assert.equal(pedidoExplicito("Não quero falar com atendente"), null);
  assert.equal(pedidoExplicito("Não quero falar com alguém"), null);
  assert.equal(pedidoExplicito("Quero falar com uma pessoa"), "humano");
  assert.equal(pedidoExplicito("Posso falar com alguém da DigiUP?"), "humano");
  assert.equal(pedidoExplicito("Me passe para um atendente, por favor"), "humano");
  const encaminhamentoDoLead = "Olá Christian! Aqui nós focamos na consultoria de treino online do Lucas Rezende, mas agradeço muito pelo contato sobre a DigiUP. Vou te direcionar para o atendimento humano para que possam verificar essa parte de presença digital, um momento por favor!";
  assert.equal(classificarRecusa(encaminhamentoDoLead), null);
  assert.equal(pedidoExplicito(encaminhamentoDoLead), null);
  assert.equal(pedidoExplicito("Vou te direcionar para o atendimento humano para que possam verificar essa parte de presença digital"), null);
  assert.equal(pedidoExplicito("Vou te encaminhar para falar com a pessoa que cuida dessa parte"), null);
});

test("uma resposta humana curta não é ignorada só por chegar rápido", () => {
  assert.equal(respostaAutomatica("Oi, consigo falar agora"), false);
  assert.equal(respostaAutomatica("Oi, tudo bem? Aqui é a recepção"), false);
});

test("reconhece saudações, confirmações, menus e avisos automáticos", () => {
  assert.equal(respostaAutomatica("Recebemos sua mensagem. Responderemos em breve."), true);
  assert.equal(respostaAutomatica("Atendimento automático. Digite 1 para continuar."), true);
  assert.equal(respostaAutomatica("Olá! Tudo bem? Como eu posso te ajudar hoje?"), true);
});

test("as respostas automáticas de hoje caem no fluxo certo", () => {
  const dentally = "Olá! Eu sou o *assistente virtual Dentally* e quero te dar boas-vindas. Este é o nosso canal oficial. Estou aqui pra ajudar você no que precisar. Antes de começarmos, me fale *Qual é o seu Nome*, assim podemos iniciar.";
  const estimulo = "Olá! Obrigado por entrar em contato com a Clínica Estimular. Sua mensagem foi recebida. Responderemos em breve.";
  const nossoRiso = "Ola! Tudo bem ? Como eu posso te ajudar hoje ?";
  const marilia = "Olá! Eu sou a Marília Pinheiro, nutricionista, como posso te ajudar?";

  assert.equal(respostaAutomatica(dentally), true);
  assert.equal(respostaAutomatica(estimulo), true);
  assert.equal(respostaAutomatica(nossoRiso), true);
  assert.equal(respostaAutomatica(marilia), true);
});

test("avisos automáticos de ausência também são reconhecidos para resposta", () => {
  const danny = "Olá! Obrigada por entrar em contato. Nossa agenda está fechada para novos agendamentos. Envie seu nome completo e objetivo da consulta.";
  const wvb = "Olá. Seja bem-vindo(a)! Deixe sua mensagem, responderemos assim que possível.";

  assert.equal(respostaAutomatica(danny), true);
  assert.equal(respostaAutomatica(wvb), true);
});

test("a IA segue novas etapas, mas não responde de novo ao mesmo texto automático", () => {
  const eventos = [
    { id: "abertura", tipo: "MENSAGEM_ENVIADA", automatica: false, texto: "Oi, tudo certo?" },
    { id: "auto-1", tipo: "RESPOSTA_RECEBIDA", automatica: true, texto: "Olá! Como posso te ajudar?" },
  ];
  eventos.push({ id: "resposta", tipo: "MENSAGEM_ENVIADA", automatica: false, texto: "Sou Christian da DigiUP." });
  eventos.push({ id: "auto-2", tipo: "RESPOSTA_RECEBIDA", automatica: true, texto: "Para direcionar, me fale seu nome." });
  assert.equal(respostaAutomaticaRepetidaJaRespondida(eventos, "auto-2"), false);
  eventos.push({ id: "resposta-2", tipo: "MENSAGEM_ENVIADA", automatica: false, texto: "Sou Christian, diretor da DigiUP." });
  eventos.push({ id: "auto-3", tipo: "RESPOSTA_RECEBIDA", automatica: true, texto: "Para direcionar, me fale seu nome!" });
  assert.equal(respostaAutomaticaRepetidaJaRespondida(eventos, "auto-3"), true);
});

test("evita loop quando o atendimento automático repete um aviso já respondido", () => {
  const eventos = [
    { id: "auto-1", tipo: "RESPOSTA_RECEBIDA", automatica: true, texto: "Estamos fora do horário. Responderemos em breve." },
    { id: "resposta-1", tipo: "MENSAGEM_ENVIADA", automatica: false, texto: "Aqui é Christian, da DigiUP. Pode me encaminhar ao responsável?" },
    { id: "auto-2", tipo: "RESPOSTA_RECEBIDA", automatica: true, texto: "Estamos fora do horário. Responderemos em breve." },
  ];
  assert.equal(respostaAutomaticaRepetidaJaRespondida(eventos, "auto-2"), true);
});
