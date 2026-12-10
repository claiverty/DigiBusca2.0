import assert from "node:assert/strict";
import test from "node:test";

import { origemDaRequisicaoValida } from "../backend/src/http/requestOrigin.ts";

const appUrl = "https://digibusca.digiuptech.com.br";

test("aceita a origem pública quando o host interno do backend é diferente", () => {
  const req = new Request("https://backend.digiuptech.com.br/api/v1/busca", {
    method: "POST",
    headers: {
      host: "backend.digiuptech.com.br",
      origin: appUrl,
      "x-forwarded-proto": "https",
    },
  });

  assert.equal(origemDaRequisicaoValida(req, appUrl), true);
});

test("recusa uma origem externa mesmo quando o host público está configurado", () => {
  const req = new Request("https://backend.digiuptech.com.br/api/v1/busca", {
    method: "POST",
    headers: {
      host: "backend.digiuptech.com.br",
      origin: "https://outro-site.example",
      "x-forwarded-proto": "https",
    },
  });

  assert.equal(origemDaRequisicaoValida(req, appUrl), false);
});

test("usa a origem direta em desenvolvimento quando APP_URL não está configurada", () => {
  const req = new Request("http://localhost:3000/api/v1/busca", {
    method: "POST",
    headers: { host: "localhost:3000", origin: "http://localhost:3000" },
  });

  assert.equal(origemDaRequisicaoValida(req, ""), true);
});

test("falha fechado quando APP_URL é inválida", () => {
  const req = new Request("https://backend.digiuptech.com.br/api/v1/busca", {
    method: "POST",
    headers: { host: "backend.digiuptech.com.br", origin: appUrl },
  });

  assert.equal(origemDaRequisicaoValida(req, "javascript:alert(1)"), false);
});
