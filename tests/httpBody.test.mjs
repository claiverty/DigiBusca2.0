import assert from "node:assert/strict";
import test from "node:test";

const { lerBytesLimitados, lerFormLimitado, lerJsonLimitado } = await import("../backend/src/http/body.ts");

test("lê o corpo dentro do limite sem alterar os bytes", async () => {
  const req = new Request("https://example.test", { method: "POST", body: "olá" });
  const bytes = await lerBytesLimitados(req, 4);
  assert.equal(new TextDecoder().decode(bytes), "olá");
});

test("interrompe um corpo em streaming que excede o limite", async () => {
  const req = new Request("https://example.test", {
    method: "POST",
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("123"));
        controller.enqueue(new TextEncoder().encode("456"));
        controller.close();
      },
    }),
    duplex: "half",
  });
  assert.equal(await lerBytesLimitados(req, 5), null);
});

test("rejeita pelo Content-Length sem ler um corpo maior", async () => {
  const req = new Request("https://example.test", {
    method: "POST",
    headers: { "content-length": "6" },
    body: "123456",
  });
  assert.equal(await lerBytesLimitados(req, 5), null);
});

test("limita JSON e diferencia conteúdo inválido de corpo grande", async () => {
  const grande = await lerJsonLimitado(new Request("https://example.test", { method: "POST", body: "123456" }), 5);
  assert.deepEqual(grande, { ok: false, status: 413 });
  const invalido = await lerJsonLimitado(new Request("https://example.test", { method: "POST", body: "{" }), 5);
  assert.deepEqual(invalido, { ok: false, status: 400 });
});

test("reconstrói multipart depois de validar o tamanho", async () => {
  const form = new FormData();
  form.set("campo", "valor");
  const req = new Request("https://example.test", { method: "POST", body: form });
  const lido = await lerFormLimitado(req, 1024);
  assert.equal(lido?.get("campo"), "valor");
});
