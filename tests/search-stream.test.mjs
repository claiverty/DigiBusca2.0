import assert from "node:assert/strict";
import test from "node:test";

import { lerNdjson } from "../backend/src/integrations/ndjson.ts";

test("entrega cada resultado antes de o fluxo terminar e recompõe eventos divididos", async () => {
  const encoder = new TextEncoder();
  let origemTerminou = false;
  let liberarPrimeiro;
  const primeiroEvento = new Promise((resolve) => { liberarPrimeiro = resolve; });
  const eventos = [];
  const corpo = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('{"tipo":"lead","nome":"A"}\n{"tipo":"lead",'));
      controller.enqueue(encoder.encode('"nome":"B"}'));
      setTimeout(() => {
        origemTerminou = true;
        controller.close();
      }, 40);
    },
  });

  const leitura = lerNdjson(corpo, (evento) => {
    eventos.push(evento);
    if (evento.nome === "A") liberarPrimeiro();
  });
  await primeiroEvento;
  assert.equal(origemTerminou, false);
  await leitura;
  assert.deepEqual(eventos, [{ tipo: "lead", nome: "A" }, { tipo: "lead", nome: "B" }]);
});

test("cancela o fluxo quando o consumidor falha", async () => {
  let cancelado = false;
  const corpo = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"tipo":"lead"}\n'));
    },
    cancel() {
      cancelado = true;
    },
  });

  await assert.rejects(lerNdjson(corpo, () => { throw new Error("falha do consumidor"); }), /falha do consumidor/);
  assert.equal(cancelado, true);
});
