import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parser = path.join(raiz, "scripts", "deploy", "parseVpsDeployPayload.py");

function executar(payload) {
  const diretorio = mkdtempSync(path.join(tmpdir(), "digibusca-deploy-test-"));
  const payloadPath = path.join(diretorio, "payload.bin");
  const imagensPath = path.join(diretorio, "images.tar.gz");
  const envPath = path.join(diretorio, ".env");
  writeFileSync(payloadPath, payload);
  writeFileSync(envPath, 'APP_SECRET="keep"\nSUPABASE_DATABASE_URL="old"\nSUPABASE_DATABASE_URL=duplicate\n', { mode: 0o644 });
  return { diretorio, payloadPath, imagensPath, envPath };
}

test("mantém o pacote legado sem alterar o .env", () => {
  const pacote = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x44, 0x49, 0x47, 0x49, 0x00, 0xff]);
  const arquivos = executar(pacote);
  try {
    const formato = execFileSync("python3", [parser, arquivos.payloadPath, arquivos.imagensPath, arquivos.envPath], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    assert.equal(formato, "legacy");
    assert.deepEqual(readFileSync(arquivos.imagensPath), pacote);
    assert.equal(readFileSync(arquivos.envPath, "utf8"), 'APP_SECRET="keep"\nSUPABASE_DATABASE_URL="old"\nSUPABASE_DATABASE_URL=duplicate\n');
    assert.equal(statSync(arquivos.envPath).mode & 0o777, 0o644);
  } finally {
    rmSync(arquivos.diretorio, { recursive: true, force: true });
  }
});

test("grava a conexão no .env e extrai as imagens sem expor a URL", () => {
  const url = "postgresql://user:example-only@pooler.local:5432/postgres?sslmode=verify-full";
  const imagens = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0xff]);
  const arquivos = executar(Buffer.concat([Buffer.from(`DIGIBUSCA_DEPLOY_V2\n${url}\n`), imagens]));
  try {
    const formato = execFileSync("python3", [parser, arquivos.payloadPath, arquivos.imagensPath, arquivos.envPath], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    const env = readFileSync(arquivos.envPath, "utf8");
    assert.equal(formato, "v2");
    assert.deepEqual(readFileSync(arquivos.imagensPath), imagens);
    assert.equal((env.match(/SUPABASE_DATABASE_URL=/g) ?? []).length, 1);
    assert.ok(env.includes(`SUPABASE_DATABASE_URL=${JSON.stringify(url)}`));
    assert.ok(env.includes('APP_SECRET="keep"'));
    assert.equal(statSync(arquivos.envPath).mode & 0o777, 0o600);
  } finally {
    rmSync(arquivos.diretorio, { recursive: true, force: true });
  }
});

test("recupera a conexão quando o wrapper SSH consome o marcador inicial", () => {
  const url = "postgresql://user:example-only@pooler.local:5432/postgres?sslmode=verify-full";
  const imagens = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0xff]);
  const arquivos = executar(Buffer.concat([Buffer.from(`${url}\n`), imagens]));
  try {
    const formato = execFileSync("python3", [parser, arquivos.payloadPath, arquivos.imagensPath, arquivos.envPath], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    const env = readFileSync(arquivos.envPath, "utf8");
    assert.equal(formato, "v2");
    assert.deepEqual(readFileSync(arquivos.imagensPath), imagens);
    assert.equal((env.match(/SUPABASE_DATABASE_URL=/g) ?? []).length, 1);
    assert.ok(env.includes(`SUPABASE_DATABASE_URL=${JSON.stringify(url)}`));
    assert.equal(statSync(arquivos.envPath).mode & 0o777, 0o600);
  } finally {
    rmSync(arquivos.diretorio, { recursive: true, force: true });
  }
});

test("ignora quebra de linha extra do segredo antes dos bytes do gzip", () => {
  const url = "postgresql://user:example-only@pooler.local:5432/postgres?sslmode=verify-full";
  const imagens = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0xff]);
  const arquivos = executar(Buffer.concat([Buffer.from(`DIGIBUSCA_DEPLOY_V2\n${url}\n\n`), imagens]));
  try {
    const formato = execFileSync("python3", [parser, arquivos.payloadPath, arquivos.imagensPath, arquivos.envPath], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    assert.equal(formato, "v2");
    assert.deepEqual(readFileSync(arquivos.imagensPath), imagens);
  } finally {
    rmSync(arquivos.diretorio, { recursive: true, force: true });
  }
});

test("lê URL e imagens de um envelope binário gzip", () => {
  const url = "postgresql://user:example-only@pooler.local:5432/postgres?sslmode=verify-full";
  const imagens = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0xff]);
  const arquivos = executar(Buffer.alloc(0));
  const diretorioPacote = path.join(arquivos.diretorio, "pacote");
  mkdirSync(diretorioPacote);
  writeFileSync(path.join(diretorioPacote, "supabase-database-url"), `${url}\n`);
  writeFileSync(path.join(diretorioPacote, "images.tar.gz"), imagens);
  execFileSync("tar", ["-czf", arquivos.payloadPath, "-C", diretorioPacote, "supabase-database-url", "images.tar.gz"]);
  try {
    const formato = execFileSync("python3", [parser, arquivos.payloadPath, arquivos.imagensPath, arquivos.envPath], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    const env = readFileSync(arquivos.envPath, "utf8");
    assert.equal(formato, "v2");
    assert.deepEqual(readFileSync(arquivos.imagensPath), imagens);
    assert.equal((env.match(/SUPABASE_DATABASE_URL=/g) ?? []).length, 1);
    assert.ok(env.includes(`SUPABASE_DATABASE_URL=${JSON.stringify(url)}`));
    assert.equal(statSync(arquivos.envPath).mode & 0o777, 0o600);
  } finally {
    rmSync(arquivos.diretorio, { recursive: true, force: true });
  }
});

test("rejeita uma URL inválida sem reescrever o .env", () => {
  const arquivos = executar(Buffer.from("DIGIBUSCA_DEPLOY_V2\nhttps://invalid.local\nimage data"));
  try {
    assert.throws(
      () => execFileSync("python3", [parser, arquivos.payloadPath, arquivos.imagensPath, arquivos.envPath], { stdio: ["ignore", "pipe", "pipe"] }),
      (error) => error?.status === 1,
    );
    assert.equal(readFileSync(arquivos.envPath, "utf8"), 'APP_SECRET="keep"\nSUPABASE_DATABASE_URL="old"\nSUPABASE_DATABASE_URL=duplicate\n');
  } finally {
    rmSync(arquivos.diretorio, { recursive: true, force: true });
  }
});

test("não passa --no-build para docker compose run", () => {
  const receiverPath = path.join(raiz, "scripts", "deploy", "vps-receive-images.sh");
  const receiver = readFileSync(receiverPath, "utf8");
  const migrationCommand = receiver.split("\n").find((line) => line.includes("compose run"));

  assert.ok(migrationCommand, "o receptor deve executar a migração Firestore");
  assert.doesNotMatch(migrationCommand, /--no-build/);
});

test("limpa os pacotes temporários após sucesso ou rollback", () => {
  const receiverPath = path.join(raiz, "scripts", "deploy", "vps-receive-images.sh");
  const receiver = readFileSync(receiverPath, "utf8");

  assert.match(receiver, /trap cleanup EXIT/);
  assert.match(receiver, /restore_previous_services\(\) \{\n    local status=\$\?\n    trap - EXIT\n    cleanup\n/);
  assert.match(receiver, /compose up --detach --no-build --wait --remove-orphans\s+trap cleanup EXIT/);
});
