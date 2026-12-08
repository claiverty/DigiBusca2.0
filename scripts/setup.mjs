#!/usr/bin/env node
/**
 * npm run setup — configura Supabase, Firebase Authentication e os serviços opcionais.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
process.chdir(raiz);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const perguntar = async (q, padrao = "") => ((await rl.question(`${q}${padrao ? ` [${padrao}]` : ""}: `)).trim() || padrao);
const sim = async (q, padrao = true) => /^s|^y/i.test(await perguntar(`${q} (s/n)`, padrao ? "s" : "n"));
const token = () => randomBytes(32).toString("base64url");
const rodar = (cmd, cwd = raiz) => execSync(cmd, { stdio: "inherit", cwd, env: process.env });

function lerEnv(arquivo) {
  const env = {};
  if (!existsSync(arquivo)) return env;
  for (const l of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}
function escreverEnv(arquivo, valores, cabecalho = "") {
  const linhas = Object.entries(valores).filter(([, v]) => v !== "").map(([k, v]) => `${k}="${String(v).replace(/"/g, '\\"')}"`);
  writeFileSync(arquivo, `${cabecalho}${linhas.join("\n")}\n`);
}

console.log("\n  DigiBusca · instalação\n");
const atual = lerEnv(".env");

console.log("  Firebase Authentication (validação do login Google no servidor):");
console.log("   Informe o Project ID do Firebase. Se o Application Default Credentials já identificar o projeto, deixe em branco.");
const FIREBASE_PROJECT_ID = await perguntar("  FIREBASE_PROJECT_ID", atual.FIREBASE_PROJECT_ID || "");
const GOOGLE_APPLICATION_CREDENTIALS = await perguntar("  Caminho para chave de serviço JSON (opcional; deixe em branco para usar ADC)", atual.GOOGLE_APPLICATION_CREDENTIALS || "");

console.log("\n  Supabase PostgreSQL (conexão do servidor na VPS):");
const SUPABASE_DATABASE_URL = await perguntar("  URI PostgreSQL do projeto Supabase", atual.SUPABASE_DATABASE_URL || "");

console.log("\n  Firebase Authentication no navegador (opcional; configure depois de registrar um app Web):");
const NEXT_PUBLIC_FIREBASE_API_KEY = await perguntar("  API key pública do app Web", atual.NEXT_PUBLIC_FIREBASE_API_KEY || "");
const NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = await perguntar("  Domínio de autenticação", atual.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "");
const NEXT_PUBLIC_FIREBASE_PROJECT_ID = await perguntar("  Project ID público", atual.NEXT_PUBLIC_FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID);
const NEXT_PUBLIC_FIREBASE_APP_ID = await perguntar("  App ID público", atual.NEXT_PUBLIC_FIREBASE_APP_ID || "");

const APP_URL = await perguntar("\n  Endereço público do DigiBusca", atual.APP_URL || "http://localhost:3000");
const env = {
  FIREBASE_PROJECT_ID,
  GOOGLE_APPLICATION_CREDENTIALS,
  SUPABASE_DATABASE_URL,
  SUPABASE_SCHEMA_AUTO_APPLY: atual.SUPABASE_SCHEMA_AUTO_APPLY || "true",
  SUPABASE_POOL_MAX: atual.SUPABASE_POOL_MAX || "4",
  NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID,
  APP_SECRET: atual.APP_SECRET || token(),
  APP_SETUP_TOKEN: atual.APP_SETUP_TOKEN || token(),
  APP_URL,
  BUSCA_URL: atual.BUSCA_URL || "http://127.0.0.1:4310",
  BUSCA_TOKEN: atual.BUSCA_TOKEN || token(),
  WHATSAPP_URL: atual.WHATSAPP_URL || "http://127.0.0.1:4320",
  WHATSAPP_TOKEN: atual.WHATSAPP_TOKEN || token(),
  VOZ_URL: atual.VOZ_URL || "http://127.0.0.1:4330",
  VOZ_TOKEN: atual.VOZ_TOKEN || token(),
};
escreverEnv(".env", env, "# Gerado pelo npm run setup. Não suba este arquivo para o GitHub.\n");
const buscaAnterior = lerEnv("servicos/busca/.env");
escreverEnv("servicos/busca/.env", { BUSCA_PORT: new URL(env.BUSCA_URL).port || "4310", BUSCA_TOKEN: env.BUSCA_TOKEN, BUSCA_LIMITE_HORA: buscaAnterior.BUSCA_LIMITE_HORA || "20", BUSCA_MAX_RESULTADOS: buscaAnterior.BUSCA_MAX_RESULTADOS || "20", GOOGLE_MAPS_HEADLESS: buscaAnterior.GOOGLE_MAPS_HEADLESS ?? "0" });
escreverEnv("servicos/voz/.env", { VOZ_PORT: new URL(env.VOZ_URL).port || "4330", VOZ_TOKEN: env.VOZ_TOKEN });
escreverEnv("servicos/whatsapp/.env", { WHATSAPP_PORT: new URL(env.WHATSAPP_URL).port || "4320", WHATSAPP_TOKEN: env.WHATSAPP_TOKEN, APP_URL: "http://127.0.0.1:3000" });
console.log("\n  ✓ .env escrito; o servidor usa Supabase PostgreSQL e Firebase apenas para validar o login Google.");

if (await sim("\n  Instalar a Busca no Google Maps (baixa o Chromium ~150 MB)?")) {
  rodar("npm install --no-audit --no-fund", path.join(raiz, "servicos/busca"));
  rodar("npx playwright install chromium", path.join(raiz, "servicos/busca"));
  console.log("  ✓ Busca pronto");
}
if (await sim("  Instalar o serviço do WhatsApp por QR code (Baileys)?")) {
  rodar("npm install --no-audit --no-fund", path.join(raiz, "servicos/whatsapp"));
  console.log("  ✓ WhatsApp pronto");
}
if (await sim("  Instalar a voz grátis (fala em português no seu computador, sem chave; ~40 MB por voz)?")) {
  rodar("npm install --no-audit --no-fund", path.join(raiz, "servicos/voz"));
  console.log("  ✓ Voz grátis pronta");
}
rl.close();
console.log(`
  Tudo pronto.

    npm run tudo     sobe o DigiBusca + os serviços instalados
    npm run dev      sobe só o DigiBusca

  Abra ${APP_URL} e use o APP_SETUP_TOKEN do .env para criar a primeira conta.
`);
