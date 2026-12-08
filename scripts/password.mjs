#!/usr/bin/env node
/** npm run senha — troca a senha de uma conta diretamente no Supabase PostgreSQL. */
import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline/promises";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(raiz);
try { process.loadEnvFile(); } catch { /* sem .env */ }

const connectionString = process.env.SUPABASE_DATABASE_URL?.trim();
if (!connectionString) throw new Error("SUPABASE_DATABASE_URL não está configurada.");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const email = (await rl.question("E-mail da conta: ")).trim().toLowerCase();
const senha = await rl.question("Senha nova (8+ caracteres): ");
rl.close();
if (senha.length < 8) {
  console.error("Senha curta demais.");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = `scrypt.${salt.toString("base64url")}.${scryptSync(senha.normalize("NFKC"), salt, 64).toString("base64url")}`;
const { Pool } = pg;
const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 });
try {
  const schema = await readFile(path.join(raiz, "database", "schema.sql"), "utf8");
  await pool.query(schema);
  const resultado = await pool.query(
    `UPDATE public.digibusca_records
     SET data = jsonb_set(
       jsonb_set(data, '{senhaHash}', to_jsonb($1::text), true),
       '{versaoSessao}', to_jsonb(COALESCE((data->>'versaoSessao')::integer, 1) + 1), true
     ), updated_at = now()
     WHERE model = 'usuario' AND data->>'email' = $2
     RETURNING 1`,
    [hash, email],
  );
  console.log(resultado.rowCount ? "Senha trocada. Entre com a nova." : "Nenhum usuário com esse e-mail.");
} finally {
  await pool.end();
}
