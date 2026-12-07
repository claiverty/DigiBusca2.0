import assert from "node:assert/strict";
import test from "node:test";

import { classificarMudancas } from "../scripts/deploy/classifyDeployTargets.mjs";
import { verificarPublicacao } from "../scripts/deploy/verifyProduction.mjs";

const semDeploy = { estaticos: false, backend: false, sistema: false, busca: false, whatsapp: false, voz: false };
const deployCompleto = { estaticos: true, backend: true, sistema: true, busca: true, whatsapp: true, voz: true };
const commitAnterior = "a".repeat(40);
const resposta = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
const respostaHtml = (corpo = "<!doctype html><html><title>DigiBusca</title></html>", status = 200) => new Response(corpo, { status, headers: { "content-type": "text/html" } });

test("mudanças no frontend atualizam assets e o servidor Next", () => {
  assert.deepEqual(classificarMudancas({ evento: "push", commitAnterior, arquivos: ["frontend/src/pages/loginPage.tsx"] }), {
    ...semDeploy,
    estaticos: true,
    backend: true,
    sistema: true,
  });
});

test("mudança em um serviço atualiza só o serviço correspondente", () => {
  for (const [servico, outro] of [["busca", "whatsapp"], ["whatsapp", "voz"], ["voz", "busca"]]) {
    assert.deepEqual(
      classificarMudancas({ evento: "push", commitAnterior, arquivos: [`servicos/${servico}/src/index.ts`] }),
      { ...semDeploy, backend: true, [servico]: true },
      `alteração em ${servico} não deve publicar ${outro}`,
    );
  }
});

test("pull requests usam a seleção incremental e validam alterações de workflow", () => {
  assert.deepEqual(
    classificarMudancas({ evento: "pull_request", commitAnterior, arquivos: ["servicos/voz/src/index.ts"] }),
    { ...semDeploy, backend: true, voz: true },
  );
  assert.deepEqual(
    classificarMudancas({ evento: "pull_request", commitAnterior, arquivos: [".github/workflows/ci.yml"] }),
    deployCompleto,
  );
});

test("mudanças no backend principal e no Worker selecionam o sistema", () => {
  for (const arquivo of ["backend/src/app.ts", "Dockerfile", "package-lock.json", "wrangler.jsonc", "cloudflare/worker.ts"]) {
    assert.deepEqual(
      classificarMudancas({ evento: "push", commitAnterior, arquivos: [arquivo] }),
      { ...semDeploy, estaticos: true, backend: true, sistema: true },
      `${arquivo} deve atualizar o sistema e os assets`,
    );
  }
});

test("arquivos de documentação não disparam publicação", () => {
  assert.deepEqual(classificarMudancas({ evento: "push", commitAnterior, arquivos: ["README.md", "docs/operacao.md", ".github/workflows/lint.yml"] }), semDeploy);
});

test("workflow de deploy e caminhos desconhecidos usam publicação completa", () => {
  assert.deepEqual(classificarMudancas({ evento: "push", commitAnterior, arquivos: [".github/workflows/deploy.yml"] }), deployCompleto);
  assert.deepEqual(classificarMudancas({ evento: "push", commitAnterior, arquivos: ["arquivo-novo.txt"] }), deployCompleto);
});

test("primeiro push sem commit anterior publica todos os serviços", () => {
  assert.deepEqual(classificarMudancas({ evento: "push", commitAnterior: "0".repeat(40), arquivos: [] }), deployCompleto);
});

test("publicação manual respeita a opção de atualizar o backend", () => {
  assert.deepEqual(classificarMudancas({ evento: "workflow_dispatch", publicarBackend: "true" }), deployCompleto);
  assert.deepEqual(classificarMudancas({ evento: "workflow_dispatch", publicarBackend: "false" }), { ...semDeploy, estaticos: true });
});

test("mudanças combinadas acumulam alvos sem publicar serviços não alterados", () => {
  assert.deepEqual(
    classificarMudancas({ evento: "push", commitAnterior, arquivos: ["frontend/src/app.tsx", "servicos/voz/src/index.ts"] }),
    { ...semDeploy, estaticos: true, backend: true, sistema: true, voz: true },
  );
});

test("checagem de publicação passa quando Worker e rota pública confirmam o estado", async () => {
  const chamadas = [];
  const resultado = await verificarPublicacao({
    versaoEsperada: "abc123",
    origemPublica: "https://app.example.com",
    idExecucao: "run-1",
    fetchImpl: async (url) => {
      chamadas.push(String(url));
      if (String(url).includes("/_digibusca/version")) return resposta({ version: "abc123" });
      if (String(url).includes("/api/health")) return resposta({ status: "ok" });
      return respostaHtml();
    },
    esperar: async () => assert.fail("não deve esperar quando o serviço está pronto"),
  });

  assert.deepEqual(resultado, { versao: "abc123", api: "ok", pagina: "ok", tentativas: { versao: 1, api: 1, pagina: 1 } });
  assert.equal(chamadas.length, 3);
  assert.ok(chamadas.some((url) => url.includes("/_digibusca/version?run=run-1-1")));
  assert.ok(chamadas.includes("https://app.example.com/api/health"));
  assert.ok(chamadas.includes("https://app.example.com/"));
});

test("checagem aguarda propagação do Worker e recuperação da rota pública", async () => {
  let versoes = 0;
  let saude = 0;
  const esperas = [];
  const resultado = await verificarPublicacao({
    versaoEsperada: "nova",
    origemPublica: "https://app.example.com",
    fetchImpl: async (url) => {
      if (String(url).includes("/_digibusca/version")) return resposta({ version: ++versoes === 1 ? "antiga" : "nova" });
      if (String(url).includes("/api/health")) return ++saude === 1 ? resposta({ status: "starting" }, 503) : resposta({ status: "ok" });
      return respostaHtml();
    },
    esperar: async (ms) => esperas.push(ms),
    tentativasApi: 2,
  });

  assert.deepEqual(resultado, { versao: "nova", api: "ok", pagina: "ok", tentativas: { versao: 2, api: 2, pagina: 1 } });
  assert.deepEqual(esperas.sort((a, b) => a - b), [2_000, 3_000]);
});

test("checagem falha se a versão pública não converge", async () => {
  let chamadasVersao = 0;
  let chamadasApi = 0;
  let chamadasPagina = 0;
  await assert.rejects(
    verificarPublicacao({
      versaoEsperada: "nova",
      origemPublica: "https://app.example.com",
      fetchImpl: async (url) => {
        if (String(url).includes("/_digibusca/version")) {
          chamadasVersao++;
          return resposta({ version: "antiga" });
        }
        if (String(url).includes("/api/health")) {
          chamadasApi++;
          return resposta({ status: "ok" });
        }
        chamadasPagina++;
        return respostaHtml();
      },
      esperar: async () => {},
      tentativasVersao: 3,
      tentativasApi: 1,
    }),
    /versão esperada não apareceu/,
  );
  assert.equal(chamadasVersao, 3);
  assert.equal(chamadasApi, 1);
  assert.equal(chamadasPagina, 1);
});

test("checagem falha se a API retorna uma resposta não saudável", async () => {
  await assert.rejects(
    verificarPublicacao({
      versaoEsperada: "nova",
      origemPublica: "https://app.example.com",
      fetchImpl: async (url) => String(url).includes("/_digibusca/version")
        ? resposta({ version: "nova" })
        : String(url).includes("/api/health") ? resposta({ status: "degraded" }) : respostaHtml(),
      esperar: async () => {},
      tentativasApi: 1,
    }),
    /API não ficou saudável/,
  );
});

test("checagem repete erros temporários de rede e falhas de leitura da API", async () => {
  let chamadasVersao = 0;
  let chamadasApi = 0;
  let esperas = 0;
  const resultado = await verificarPublicacao({
    versaoEsperada: "nova",
    origemPublica: "https://app.example.com",
    fetchImpl: async (url) => {
      if (String(url).includes("/_digibusca/version")) {
        chamadasVersao++;
        if (chamadasVersao === 1) throw new Error("conexão reiniciada");
        return resposta({ version: "nova" });
      }
      if (String(url).includes("/api/health")) {
        chamadasApi++;
        if (chamadasApi === 1) return resposta({ erro: "JSON inesperado" }, 502);
        return resposta({ status: "ok" });
      }
      return respostaHtml();
    },
    esperar: async () => { esperas++; },
    tentativasVersao: 2,
    tentativasApi: 2,
  });

  assert.deepEqual(resultado, { versao: "nova", api: "ok", pagina: "ok", tentativas: { versao: 2, api: 2, pagina: 1 } });
  assert.equal(chamadasVersao, 2);
  assert.equal(chamadasApi, 2);
  assert.equal(esperas, 2);
});

test("checagem falha se a página inicial real retorna erro de servidor", async () => {
  await assert.rejects(
    verificarPublicacao({
      versaoEsperada: "nova",
      origemPublica: "https://app.example.com",
      fetchImpl: async (url) => {
        if (String(url).includes("/_digibusca/version")) return resposta({ version: "nova" });
        if (String(url).includes("/api/health")) return resposta({ status: "ok" });
        return respostaHtml("Internal Server Error", 500);
      },
      esperar: async () => {},
      tentativasPagina: 1,
    }),
    /página SSR pública não ficou saudável.*HTTP 500/,
  );
});

test("checagem rejeita parâmetros de tentativas inválidos", async () => {
  let chamadas = 0;
  const fetchImpl = async () => {
    chamadas++;
    return resposta({});
  };
  await assert.rejects(verificarPublicacao({
    versaoEsperada: "nova",
    fetchImpl,
    tentativasApi: 0,
  }), /tentativasApi precisa ser um inteiro positivo/);
  assert.equal(chamadas, 0);
});

test("checagem rejeita origens ausentes ou inválidas antes da rede", async () => {
  let chamadas = 0;
  const fetchImpl = async () => {
    chamadas++;
    return resposta({});
  };
  await assert.rejects(verificarPublicacao({ versaoEsperada: "nova", origemPublica: "", fetchImpl }), /origemPublica está vazio/);
  await assert.rejects(verificarPublicacao({ versaoEsperada: "nova", origemPublica: "ftp://app.example.com", fetchImpl }), /HTTP ou HTTPS/);
  assert.equal(chamadas, 0);
});
