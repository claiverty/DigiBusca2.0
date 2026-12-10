import assert from "node:assert/strict";
import test from "node:test";

const { pixCopiaCola } = await import("../backend/src/integrations/pix.ts");

test("gera código Pix EMV válido com CRC16 e valor formatado", () => {
  const codigo = pixCopiaCola({
    chave: "contato@digibusca.com.br",
    nome: "Clínica São João",
    cidade: "São Paulo",
    valorCentavos: 19950,
    txid: "abc-123!",
  });

  assert.ok(codigo.startsWith("000201"));
  assert.ok(codigo.includes("5303986"));
  assert.ok(codigo.includes("5406199.50"));
  assert.ok(codigo.includes("5802BR"));
  assert.ok(codigo.includes("Clinica Sao Joao"));
  assert.ok(codigo.includes("Sao Paulo"));
  assert.ok(codigo.includes("0506abc123"));
  assert.match(codigo, /6304[0-9A-F]{4}$/);
});

test("usa fallback seguro quando nome ou txid ficam vazios após sanitização", () => {
  const codigo = pixCopiaCola({
    chave: "+5511999999999",
    nome: "!!!",
    cidade: "???",
    valorCentavos: 100,
    txid: "---",
  });

  assert.ok(codigo.includes("5901X"));
  assert.ok(codigo.includes("6001X"));
  assert.ok(codigo.includes("0503***"));
  assert.match(codigo, /6304[0-9A-F]{4}$/);
});
