#!/usr/bin/env node
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const execFileAsync = promisify(execFile);
const connectionString = process.env.SUPABASE_DATABASE_URL?.trim();
if (!connectionString) throw new Error("SUPABASE_DATABASE_URL precisa apontar para o Postgres isolado do CI.");

const adminUrl = new URL(connectionString);
const database = decodeURIComponent(adminUrl.pathname.replace(/^\//, ""));
const host = adminUrl.hostname.replace(/^\[|\]$/g, "");
if (!["localhost", "127.0.0.1", "::1"].includes(host) || database !== "digibusca_test") {
  throw new Error("Este teste só pode rodar contra o banco local digibusca_test; nenhuma conexão externa será usada.");
}

const papeisDataApi = ["anon", "authenticated", "service_role"];
const senhaRuntime = randomBytes(24).toString("base64url");
const urlRuntime = new URL(adminUrl);
urlRuntime.username = "digibusca_runtime";
urlRuntime.password = senhaRuntime;

const admin = new Client({ connectionString });
await admin.connect();
try {
  const { rows: [permissoes] } = await admin.query(
    "SELECT rolsuper, rolcreaterole FROM pg_roles WHERE rolname = current_user",
  );
  if (!permissoes || (!permissoes.rolsuper && !permissoes.rolcreaterole)) {
    throw new Error("O teste precisa do papel administrador descartável do Postgres do CI.");
  }

  for (const papel of papeisDataApi) {
    const { rowCount } = await admin.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [papel]);
    if (!rowCount) await admin.query(`CREATE ROLE ${papel} NOLOGIN`);
  }

  const { rowCount: runtimeExiste } = await admin.query(
    "SELECT 1 FROM pg_roles WHERE rolname = 'digibusca_runtime'",
  );
  const atributosRuntime = `WITH LOGIN PASSWORD '${senhaRuntime}' NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`;
  if (runtimeExiste) await admin.query(`ALTER ROLE digibusca_runtime ${atributosRuntime}`);
  else await admin.query(`CREATE ROLE digibusca_runtime ${atributosRuntime}`);
} finally {
  await admin.end();
}

const raiz = new URL("../../", import.meta.url);
const raizPath = fileURLToPath(raiz);
const { stdout } = await execFileAsync(process.execPath, [fileURLToPath(new URL("./applySchema.mjs", import.meta.url))], {
  cwd: raizPath,
  timeout: 30_000,
  maxBuffer: 1024 * 1024,
  env: {
    ...process.env,
    SUPABASE_MIGRATION_DATABASE_URL: connectionString,
    SUPABASE_APP_DATABASE_URL: urlRuntime.href,
    DIGIBUSCA_ROOT: raizPath,
  },
});
assert.match(stdout, /Schema aplicado; papel de runtime restrito e verificado\./);

const verificador = new Client({ connectionString });
await verificador.connect();
try {
  const { rows: papeis } = await verificador.query(
    `SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls, rolcanlogin,
      has_table_privilege(oid, 'public.digibusca_records', 'SELECT') AS can_select,
      has_table_privilege(oid, 'public.digibusca_records', 'INSERT') AS can_insert,
      has_table_privilege(oid, 'public.digibusca_records', 'UPDATE') AS can_update,
      has_table_privilege(oid, 'public.digibusca_records', 'DELETE') AS can_delete,
      has_table_privilege(oid, 'public.digibusca_records', 'TRUNCATE') AS can_truncate,
      has_function_privilege(oid, 'public.digibusca_workspace_id()', 'EXECUTE') AS can_read_workspace
     FROM pg_roles WHERE rolname = ANY($1::text[]) ORDER BY rolname`,
    [papeisDataApi],
  );
  assert.equal(papeis.length, papeisDataApi.length);
  for (const papel of papeis) {
    assert.equal(papel.rolsuper, false, `${papel.rolname} não pode ser superusuário`);
    assert.equal(papel.rolcreatedb, false, `${papel.rolname} não pode criar banco`);
    assert.equal(papel.rolcreaterole, false, `${papel.rolname} não pode criar papéis`);
    assert.equal(papel.rolbypassrls, false, `${papel.rolname} não pode ignorar RLS`);
    assert.equal(papel.rolcanlogin, false, `${papel.rolname} não deve aceitar login direto`);
    for (const privilegio of ["can_select", "can_insert", "can_update", "can_delete", "can_truncate", "can_read_workspace"]) {
      assert.equal(papel[privilegio], false, `${papel.rolname} não pode usar ${privilegio}`);
    }
  }
} finally {
  await verificador.end();
}

console.log("Schema aplicado; login de runtime e papéis da Data API verificados contra Postgres isolado.");
