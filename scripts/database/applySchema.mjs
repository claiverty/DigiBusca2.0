#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const migrationUrl = process.env.SUPABASE_MIGRATION_DATABASE_URL?.trim();
const runtimeUrl = process.env.SUPABASE_APP_DATABASE_URL?.trim();
if (!migrationUrl || !runtimeUrl) {
  throw new Error("Configure as URLs de migração e de runtime do Supabase.");
}

const migrationPool = new Pool({
  connectionString: migrationUrl,
  max: 1,
  connectionTimeoutMillis: 10_000,
  application_name: "digibusca-schema-migration",
});

try {
  const { rows } = await migrationPool.query(
    "SELECT r.rolsuper, r.rolcreaterole FROM pg_roles r WHERE r.rolname = current_user",
  );
  if (!rows[0] || (!rows[0].rolsuper && !rows[0].rolcreaterole)) {
    throw new Error("A credencial de migração não pode criar e ajustar o papel do app.");
  }

  const schema = await readFile(new URL("../../database/schema.sql", import.meta.url), "utf8");
  await migrationPool.query(schema);
  const { rows: apiRoles } = await migrationPool.query(`
    SELECT r.rolname,
      has_table_privilege(r.oid, 'public.digibusca_records', 'SELECT') AS can_read,
      has_table_privilege(r.oid, 'public.digibusca_records', 'INSERT') AS can_insert,
      has_table_privilege(r.oid, 'public.digibusca_records', 'UPDATE') AS can_update,
      has_table_privilege(r.oid, 'public.digibusca_records', 'DELETE') AS can_delete,
      has_table_privilege(r.oid, 'public.digibusca_records', 'TRUNCATE') AS can_truncate
    FROM pg_roles r
    WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
  `);
  if (apiRoles.some((role) => Object.values(role).some((privilege) => privilege === true))) {
    throw new Error("Um papel da Data API ainda tem acesso à tabela do app.");
  }
} finally {
  await migrationPool.end();
}

const runtimePool = new Pool({
  connectionString: runtimeUrl,
  max: 1,
  connectionTimeoutMillis: 10_000,
  application_name: "digibusca-runtime-check",
});

try {
  const { rows } = await runtimePool.query(`
    SELECT current_user AS role,
      r.rolsuper,
      r.rolcreatedb,
      r.rolcreaterole,
      r.rolbypassrls,
      c.relrowsecurity,
      c.relforcerowsecurity,
      has_schema_privilege(current_user, 'public', 'CREATE') AS can_create_schema,
      has_table_privilege(current_user, 'public.digibusca_records', 'TRUNCATE') AS can_truncate,
      EXISTS (
        SELECT 1 FROM pg_policies p
        WHERE p.schemaname = 'public'
          AND p.tablename = 'digibusca_records'
          AND p.policyname = 'digibusca_runtime_access'
          AND current_user = ANY(p.roles::text[])
      ) AS has_runtime_policy
    FROM pg_roles r
    JOIN pg_class c ON c.relname = 'digibusca_records'
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    WHERE r.rolname = current_user
  `);
  const role = rows[0];
  if (!role || role.role !== "digibusca_runtime") {
    throw new Error("A URL de runtime não autentica como digibusca_runtime.");
  }
  if (role.rolsuper || role.rolcreatedb || role.rolcreaterole || role.rolbypassrls) {
    throw new Error("O papel de runtime ainda possui privilégios administrativos.");
  }
  if (!role.relrowsecurity || !role.relforcerowsecurity || role.can_create_schema || role.can_truncate || !role.has_runtime_policy) {
    throw new Error("A tabela não está restrita ao papel de runtime esperado.");
  }
  await runtimePool.query("SELECT 1 FROM public.digibusca_records LIMIT 0");
  const client = await runtimePool.connect();
  const probeId = `schema-check-${randomUUID()}`;
  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO public.digibusca_records (model, id, data) VALUES ('runtime_check', $1, '{}'::jsonb)",
      [probeId],
    );
    await client.query(
      "UPDATE public.digibusca_records SET data = '{\"ok\":true}'::jsonb WHERE model = 'runtime_check' AND id = $1",
      [probeId],
    );
    await client.query(
      "DELETE FROM public.digibusca_records WHERE model = 'runtime_check' AND id = $1",
      [probeId],
    );
    await client.query("ROLLBACK");
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    throw new Error("O papel de runtime não conseguiu validar operações CRUD com RLS.");
  } finally {
    client.release();
  }
  console.log("Schema aplicado; papel de runtime restrito e verificado.");
} finally {
  await runtimePool.end();
}
