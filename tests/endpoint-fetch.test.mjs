import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";

const { fetchIntegracao, resolverDestino } = await import("../backend/src/http/endpointFetch.ts");

test("valida esquemas, credenciais, IPs locais e endereços de metadados", async () => {
  await assert.rejects(resolverDestino(new URL("file:///etc/passwd")));
  await assert.rejects(resolverDestino(new URL("https://usuario:senha@example.com")));
  await assert.rejects(resolverDestino(new URL("http://127.0.0.1")));
  await assert.rejects(resolverDestino(new URL("http://169.254.169.254"), true));
  await assert.rejects(resolverDestino(new URL("http://1.1.1.1")), /HTTPS/);
  assert.deepEqual(await resolverDestino(new URL("http://127.0.0.1"), true), [{ address: "127.0.0.1", family: 4 }]);
});

test("fixa o destino validado e não segue redirecionamentos", async (t) => {
  let destinoRedirecionadoAcessado = false;
  const servidor = createServer((req, res) => {
    if (req.url === "/redirecionar") {
      res.writeHead(302, { location: "/destino" }).end();
      return;
    }
    if (req.url === "/destino") destinoRedirecionadoAcessado = true;
    res.writeHead(200, { "content-type": "text/plain" }).end("ok");
  });
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => servidor.close((erro) => erro ? reject(erro) : resolve())));
  const endereco = servidor.address();
  assert.ok(endereco && typeof endereco === "object");
  const base = `http://127.0.0.1:${endereco.port}`;

  const resposta = await fetchIntegracao(`${base}/`, {}, true);
  assert.equal(await resposta.text(), "ok");
  await assert.rejects(fetchIntegracao(`${base}/redirecionar`, {}, true));
  assert.equal(destinoRedirecionadoAcessado, false);
});
