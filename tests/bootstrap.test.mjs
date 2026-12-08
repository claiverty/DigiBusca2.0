import assert from "node:assert/strict";
import test from "node:test";

const { tokenInstalacaoValido } = await import("../backend/src/application/bootstrap.ts");

test("primeira conta em produção exige um token de instalação forte", () => {
  const token = "segredo-de-instalacao-com-mais-de-32-caracteres";
  assert.equal(tokenInstalacaoValido(token, token, true), true);
  assert.equal(tokenInstalacaoValido(`${token}x`, token, true), false);
  assert.equal(tokenInstalacaoValido(token, undefined, true), false);
  assert.equal(tokenInstalacaoValido("curto", "curto", true), false);
});

test("ambiente local continua permitindo o primeiro acesso sem segredo configurado", () => {
  assert.equal(tokenInstalacaoValido("", undefined, false), true);
  assert.equal(tokenInstalacaoValido("errado", "x".repeat(32), false), false);
});
