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

test("envia FormData global como multipart ao usar o fetch isolado do undici", async (t) => {
  let recebido;
  const servidor = createServer(async (req, res) => {
    const partes = [];
    for await (const parte of req) partes.push(parte);
    recebido = { contentType: req.headers["content-type"], corpo: Buffer.concat(partes).toString("latin1") };
    res.writeHead(200, { "content-type": "application/json" }).end('{"text":"transcrição de teste"}');
  });
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => servidor.close((erro) => erro ? reject(erro) : resolve())));
  const endereco = servidor.address();
  assert.ok(endereco && typeof endereco === "object");

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array([65, 85, 68, 73, 79])], { type: "audio/ogg" }), "audio.ogg");
  form.append("model_id", "scribe_v2");
  form.append("language_code", "por");
  const resposta = await fetchIntegracao(`http://127.0.0.1:${endereco.port}/speech-to-text`, { method: "POST", body: form }, true);

  assert.equal(resposta.status, 200);
  assert.match(recebido.contentType, /^multipart\/form-data; boundary=/);
  assert.match(recebido.corpo, /name="file"; filename="audio\.ogg"/);
  assert.match(recebido.corpo, /name="model_id"\r\n\r\nscribe_v2/);
  assert.match(recebido.corpo, /name="language_code"\r\n\r\npor/);
  assert.ok(!recebido.corpo.includes("[object FormData]"));
});

test("registra falhas externas sem guardar caminho, query ou segredo e limita logs repetidos", async (t) => {
  const servidor = createServer((_req, res) => res.writeHead(503).end("indisponível"));
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => servidor.close((erro) => erro ? reject(erro) : resolve())));
  const endereco = servidor.address();
  assert.ok(endereco && typeof endereco === "object");
  const url = `http://127.0.0.1:${endereco.port}/rota-privada?token=segredo-teste`;
  const logs = [];
  const warnOriginal = console.warn;
  console.warn = (linha) => logs.push(String(linha));
  t.after(() => { console.warn = warnOriginal; });

  for (let indice = 0; indice < 2; indice += 1) {
    const resposta = await fetchIntegracao(url, { headers: { authorization: "Bearer segredo-header" } }, true);
    await resposta.body?.cancel();
  }

  assert.equal(logs.length, 1, "repetições da mesma falha são limitadas por host e status");
  const registro = JSON.parse(logs[0]);
  assert.equal(registro.evento, "integracao_http_falha");
  assert.equal(registro.host, "127.0.0.1");
  assert.equal(registro.classe, "provedor_http");
  assert.equal(registro.status, 503);
  assert.equal(typeof registro.duracaoMs, "number");
  assert.ok(!logs[0].includes("rota-privada"));
  assert.ok(!logs[0].includes("token"));
  assert.ok(!logs[0].includes("segredo-teste"));
  assert.ok(!logs[0].includes("segredo-header"));
  assert.ok(!logs[0].includes("indisponível"));

  await assert.rejects(fetchIntegracao("http://169.254.169.254/latest/meta-data?token=segredo-teste", {}, true));
  assert.equal(logs.length, 2);
  const bloqueio = JSON.parse(logs[1]);
  assert.equal(bloqueio.host, "169.254.169.254");
  assert.equal(bloqueio.classe, "bloqueio_politica");
  assert.ok(!logs[1].includes("latest/meta-data"));
  assert.ok(!logs[1].includes("segredo-teste"));
});
