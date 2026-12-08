import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

try { process.loadEnvFile(); } catch { /* CI injects the test connection directly. */ }
const { db, nomeDoBanco, compilarWhere } = await import("../backend/src/data/database.ts");

function assertPlaceholdersContiguos(sql, valores) {
  const usados = [...new Set([...sql.matchAll(/\$(\d+)/g)].map(([, numero]) => Number(numero)))].sort((a, b) => a - b);
  assert.deepEqual(usados, Array.from({ length: valores.length - 1 }, (_, indice) => indice + 2));
}

test("compilador de filtros não deixa parâmetro órfão em `not: null`", () => {
  const valores = ["negocio"];
  const sql = compilarWhere({
    etapa: "ENCONTRADO",
    whatsapp: { not: null },
    semWhatsapp: false,
    conversaPausada: false,
  }, valores, "negocio");

  assertPlaceholdersContiguos(sql, valores);
});

test("compilador de filtros vazios não deixa parâmetro órfão em `in: []`", () => {
  const valores = ["negocio"];
  const sql = compilarWhere({
    etapa: { in: [] },
    conversaPausada: false,
  }, valores, "negocio");

  assertPlaceholdersContiguos(sql, valores);
});

test("adaptador Supabase preserva consultas, relações, agregações e transações", {
  skip: !process.env.SUPABASE_DATABASE_URL,
}, async () => {
  const prefixo = `test-${randomUUID()}`;
  try {
    assert.equal(nomeDoBanco, "Supabase Postgres");

    const primeiro = await db.negocio.create({ data: {
      id: `${prefixo}-lead-a`, nome: `${prefixo}-Alfa`, etapa: "FECHADO", valorFechado: 1250,
    } });
    const segundo = await db.negocio.create({ data: {
      id: `${prefixo}-lead-b`, nome: `${prefixo}-Beta`, etapa: "ENCONTRADO", valorFechado: 0,
    } });
    assert.ok(primeiro.criadoEm instanceof Date);

    const evento = await db.evento.create({ data: {
      id: `${prefixo}-evento`, negocioId: primeiro.id, agente: "teste", tipo: "TESTE",
      texto: "mensagem do teste", porAgente: true, criadoEm: new Date(),
    } });

    const relacionados = await db.negocio.findUnique({
      where: { id: primeiro.id },
      include: { eventos: { where: { tipo: "TESTE" } }, _count: { select: { eventos: { where: { tipo: "TESTE" } } } } },
    });
    assert.equal(relacionados.eventos.length, 1);
    assert.equal(relacionados.eventos[0].id, evento.id);
    assert.equal(relacionados._count.eventos, 1);

    const pagina = await db.negocio.findMany({
      where: { OR: [{ id: primeiro.id }, { id: segundo.id }] },
      orderBy: { nome: "asc" }, skip: 1, take: 1,
      select: { id: true, nome: true },
    });
    assert.equal(pagina.length, 1);
    assert.equal(pagina[0].id, segundo.id);

    const atualizada = await db.negocio.update({ where: { id: primeiro.id }, data: { visitas: { increment: 2 } } });
    assert.equal(atualizada.visitas, 2);

    const agregado = await db.negocio.aggregate({
      where: { id: { in: [primeiro.id, segundo.id] }, etapa: "FECHADO" },
      _sum: { valorFechado: true }, _count: { _all: true },
    });
    assert.equal(agregado._sum.valorFechado, 1250);
    assert.equal(agregado._count._all, 1);

    await db.gasto.create({ data: { id: `${prefixo}-gasto-a`, tipo: "teste", grupo: "teste", provedor: "local", custoMicro: 100 } });
    await db.gasto.create({ data: { id: `${prefixo}-gasto-b`, tipo: "teste", grupo: "teste", provedor: "local", custoMicro: 250 } });
    const grupos = await db.gasto.groupBy({ by: ["tipo"], where: { id: { startsWith: prefixo } }, _sum: { custoMicro: true }, _count: { _all: true } });
    assert.equal(grupos.length, 1);
    assert.equal(grupos[0]._sum.custoMicro, 350);
    assert.equal(grupos[0]._count._all, 2);

    const config = await db.config.upsert({
      where: { chave: `${prefixo}-config` },
      create: { chave: `${prefixo}-config`, valor: "antes" },
      update: { valor: "depois" },
    });
    assert.equal(config.valor, "antes");
    const configAtualizada = await db.config.upsert({
      where: { chave: `${prefixo}-config` },
      create: { chave: `${prefixo}-config`, valor: "ignorado" },
      update: { valor: "depois" },
    });
    assert.equal(configAtualizada.valor, "depois");

    const concorrente = await db.negocio.create({ data: {
      id: `${prefixo}-fila`, nome: `${prefixo}-Fila`, etapa: "ENCONTRADO",
    } });
    const reservar = () => db.$transaction(async (tx) => {
      const livre = await tx.negocio.findFirst({ where: { id: concorrente.id, etapa: "ENCONTRADO" } });
      if (!livre) return false;
      await new Promise((resolve) => setTimeout(resolve, 20));
      await tx.negocio.update({ where: { id: concorrente.id }, data: { etapa: "VALIDADO" } });
      return true;
    });
    assert.equal((await Promise.all([reservar(), reservar()])).filter(Boolean).length, 1);

    await assert.rejects(db.$transaction(async (tx) => {
      await tx.negocio.create({ data: { id: `${prefixo}-rollback`, nome: "Rollback" } });
      throw new Error("rollback do teste");
    }), /rollback do teste/);
    assert.equal(await db.negocio.findUnique({ where: { id: `${prefixo}-rollback` } }), null);

    await db.negocio.delete({ where: { id: primeiro.id } });
    assert.equal(await db.evento.findUnique({ where: { id: evento.id } }), null);
  } finally {
    for (const modelo of ["evento", "previa", "cobranca", "mensagemAvulsa", "gasto", "negocio", "config"]) {
      if (modelo === "config") await db.config.deleteMany({ where: { chave: `${prefixo}-config` } });
      else await db[modelo].deleteMany({ where: { id: { startsWith: prefixo } } });
    }
  }
});
