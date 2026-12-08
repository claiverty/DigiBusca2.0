#!/usr/bin/env node
/** Copia os registros do Firestore para o Supabase sem apagar nem alterar a origem. */
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import pg from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(raiz);
try { process.loadEnvFile(); } catch { /* .env é opcional quando as variáveis já foram exportadas. */ }

const colecoes = {
  usuarios: "usuario",
  tokensSenha: "tokenSenha",
  configuracoes: "config",
  negocios: "negocio",
  eventos: "evento",
  modelos: "modelo",
  previas: "previa",
  itensListaNegra: "itemListaNegra",
  skills: "skill",
  chavesApi: "chaveApi",
  cobrancas: "cobranca",
  conversasAvulsas: "conversaAvulsa",
  mensagensAvulsas: "mensagemAvulsa",
  gastos: "gasto",
};

function converter(valor) {
  if (valor instanceof Timestamp) return valor.toDate().toISOString();
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) return valor.map(converter);
  if (valor && typeof valor === "object") return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, converter(item)]));
  return valor;
}

async function materializar(documento, modelo) {
  const dados = converter(documento.data() ?? {});
  const fragmentos = dados.__fragmentos;
  delete dados.__fragmentos;
  if (fragmentos && typeof fragmentos === "object") {
    const snapshot = await documento.ref.collection("fragmentos").get();
    const porCampo = new Map();
    for (const parte of snapshot.docs) {
      const separador = parte.id.lastIndexOf("_");
      const campo = parte.id.slice(0, separador);
      const indice = Number(parte.id.slice(separador + 1));
      const lista = porCampo.get(campo) ?? [];
      lista[indice] = String(parte.get("valor") ?? "");
      porCampo.set(campo, lista);
    }
    for (const [campo, total] of Object.entries(fragmentos)) {
      const partes = porCampo.get(campo) ?? [];
      const quantidade = Number(total);
      if (!Number.isInteger(quantidade) || quantidade < 0 || Array.from({ length: quantidade }, (_, indice) => partes[indice]).some((parte) => typeof parte !== "string")) {
        throw new Error(`Fragmentos incompletos no Firestore: ${documento.ref.path}, campo ${campo}.`);
      }
      dados[campo] = Array.from({ length: quantidade }, (_, indice) => partes[indice]).join("");
    }
  }
  if (modelo !== "config" && dados.id === undefined) dados.id = documento.id;
  return { modelo, id: documento.id, dados };
}

function lotes(itens, tamanho) {
  const resultado = [];
  for (let inicio = 0; inicio < itens.length; inicio += tamanho) resultado.push(itens.slice(inicio, inicio + tamanho));
  return resultado;
}

const argumentos = new Set(process.argv.slice(2));
const substituir = argumentos.has("--refresh");
const aplicarSeVazio = argumentos.has("--apply-if-empty");
const aplicar = substituir || argumentos.has("--apply") || aplicarSeVazio;
const connectionString = process.env.SUPABASE_DATABASE_URL?.trim();
if (!connectionString) throw new Error("Defina SUPABASE_DATABASE_URL no .env antes de migrar.");
if (substituir) console.log("Modo destrutivo: substituindo os dados do Supabase por um snapshot final do Firestore.");
else if (aplicarSeVazio) console.log("Modo de importação inicial: só grava se o Supabase estiver vazio.");
else if (!aplicar) console.log("Modo de conferência: nenhum dado será gravado. Use --apply para copiar os registros.");

const { Pool } = pg;
const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 });
let app;

try {
  const schema = await readFile(path.join(raiz, "database", "schema.sql"), "utf8");
  await pool.query(schema);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const totalAtual = Number((await client.query("SELECT COUNT(*)::text AS total FROM public.digibusca_records")).rows[0]?.total ?? 0);
    if (aplicarSeVazio && totalAtual > 0) {
      await client.query("ROLLBACK");
      console.log(`Importação ignorada: o Supabase já tem ${totalAtual} registro(s); os dados atuais foram preservados.`);
    } else {
      if (aplicar && totalAtual > 0 && !substituir) {
        throw new Error(`O Supabase já tem ${totalAtual} registro(s). Para evitar sobrescrever dados, a importação só roda em uma tabela vazia.`);
      }
      if (substituir) await client.query("DELETE FROM public.digibusca_records");

      app = getApps().find((item) => item.name === "[DEFAULT]") ?? initializeApp({
        credential: applicationDefault(),
        ...(process.env.FIREBASE_PROJECT_ID?.trim() ? { projectId: process.env.FIREBASE_PROJECT_ID.trim() } : {}),
      });
      const firestore = getFirestore(app);

      let totalOrigem = 0;
      let totalCopiado = 0;
      for (const [colecao, modelo] of Object.entries(colecoes)) {
        const snapshot = await firestore.collection(colecao).get();
        const documentos = await Promise.all(snapshot.docs.map((documento) => materializar(documento, modelo)));
        totalOrigem += documentos.length;
        let copiados = 0;
        for (const lote of lotes(documentos, 150)) {
          const valores = [];
          const marcadores = lote.map((registro, indice) => {
            const base = indice * 3;
            valores.push(registro.modelo, registro.id, JSON.stringify(registro.dados));
            return `($${base + 1}, $${base + 2}, $${base + 3}::jsonb)`;
          });
          if (aplicar && marcadores.length) {
            const inseridos = await client.query(
              `INSERT INTO public.digibusca_records (model, id, data) VALUES ${marcadores.join(", ")} ON CONFLICT DO NOTHING RETURNING 1`,
              valores,
            );
            copiados += inseridos.rowCount ?? 0;
          }
        }
        totalCopiado += copiados;
        console.log(`${modelo}: ${documentos.length} encontrados${aplicar ? `, ${copiados} copiados` : ""}`);
      }

      if (aplicar && totalCopiado !== totalOrigem) {
        throw new Error(`Migração incompleta (${totalCopiado}/${totalOrigem}). A transação foi cancelada para preservar todos os dados.`);
      }
      if (aplicar) await client.query("COMMIT");
      else await client.query("ROLLBACK");
      console.log(aplicar
        ? `Migração concluída: ${totalCopiado} de ${totalOrigem} registros copiados. O Firestore original foi mantido.`
        : `Conferência concluída: ${totalOrigem} registros encontrados no Firestore.`);
    }
  } catch (falha) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw falha;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
  await app?.delete().catch(() => undefined);
}
