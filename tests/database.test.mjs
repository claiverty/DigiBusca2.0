import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Client } from "pg";

// CI injects an isolated Postgres URL. Do not load the app's .env here: these
// integration tests write temporary rows and .env can point to production.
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
    assert.equal(segundo.naoContatar, false);
    assert.equal(segundo.prospeccaoIniciadaEm, null);
    const bloqueado = await db.negocio.create({ data: {
      id: `${prefixo}-lead-optout`, nome: `${prefixo}-Optout`, etapa: "DESCARTADO", motivoDescarte: "nao_contatar", naoContatar: true,
    } });
    assert.equal((await db.negocio.findUnique({ where: { id: bloqueado.id }, select: { naoContatar: true } })).naoContatar, true);

    const evento = await db.evento.create({ data: {
      id: `${prefixo}-evento`, negocioId: primeiro.id, agente: "teste", tipo: "TESTE",
      texto: "mensagem do teste", porAgente: true, criadoEm: new Date(),
    } });

    await db.evento.create({ data: {
      id: `${prefixo}-resposta-a1`, negocioId: primeiro.id, agente: "teste", tipo: "RESPOSTA_RECEBIDA",
      texto: "resposta humana", lidaEm: null,
    } });
    await db.evento.create({ data: {
      id: `${prefixo}-resposta-a2`, negocioId: primeiro.id, agente: "teste", tipo: "RESPOSTA_RECEBIDA",
      texto: "saudação automática", automatica: true, lidaEm: null,
    } });
    await db.evento.create({ data: {
      id: `${prefixo}-resposta-b`, negocioId: segundo.id, agente: "teste", tipo: "RESPOSTA_RECEBIDA",
      texto: "resposta já lida", lidaEm: new Date(),
    } });

    const agendadaEm = new Date(Date.now() - 1_000);
    const respostaAgendada = await db.evento.create({ data: {
      id: prefixo + "-resposta-agendada", negocioId: primeiro.id, agente: "CONVERSA", tipo: "RESPOSTA_RECEBIDA",
      texto: "resposta com trabalho persistente", lidaEm: new Date(), iaRespostaEstado: "PENDENTE", iaRespostaAgendadaEm: agendadaEm, iaRespostaTentativas: 0,
    } });
    assert.equal(respostaAgendada.iaRespostaEstado, "PENDENTE");
    assert.ok(respostaAgendada.iaRespostaAgendadaEm instanceof Date);
    assert.equal(respostaAgendada.iaRespostaTentativas, 0);
    const reservarResposta = () => db.$transaction(async (tx) => {
      const livre = await tx.evento.findFirst({
        where: { id: respostaAgendada.id, iaRespostaEstado: "PENDENTE", iaRespostaAgendadaEm: { lte: new Date() } },
      });
      if (!livre) return false;
      await tx.evento.update({ where: { id: livre.id }, data: { iaRespostaEstado: "PROCESSANDO", iaRespostaTentativas: { increment: 1 } } });
      return true;
    });
    assert.equal((await Promise.all([reservarResposta(), reservarResposta()])).filter(Boolean).length, 1);
    const respostaReservada = await db.evento.findUnique({ where: { id: respostaAgendada.id } });
    assert.equal(respostaReservada.iaRespostaEstado, "PROCESSANDO");
    assert.equal(respostaReservada.iaRespostaTentativas, 1);

    const contatosComRespostaNova = await db.evento.groupBy({
      by: ["negocioId"],
      where: { negocioId: { in: [primeiro.id, segundo.id] }, tipo: "RESPOSTA_RECEBIDA", lidaEm: null },
      _count: { _all: true },
    });
    assert.equal(contatosComRespostaNova.length, 1);
    assert.equal(contatosComRespostaNova[0].negocioId, primeiro.id);
    assert.equal(contatosComRespostaNova[0]._count._all, 2);

    const conversaAgendada = await db.conversaAvulsa.create({ data: {
      id: `${prefixo}-avulsa-nova`, jid: `${prefixo}-nova@s.whatsapp.net`, naoLidas: 2,
    } });
    assert.equal(conversaAgendada.conversaPausada, false);
    const conversaPausada = await db.conversaAvulsa.update({ where: { id: conversaAgendada.id }, data: { conversaPausada: true } });
    assert.equal(conversaPausada.conversaPausada, true);
    const mensagemAvulsaAgendada = await db.mensagemAvulsa.create({ data: {
      conversaId: conversaAgendada.id, externoId: `${prefixo}-mensagem-agendada`, deMim: false,
      texto: "resposta avulsa com trabalho persistente", iaRespostaEstado: "PENDENTE",
      iaRespostaAgendadaEm: agendadaEm, iaRespostaTentativas: 0,
    } });
    assert.equal(mensagemAvulsaAgendada.iaRespostaEstado, "PENDENTE");
    assert.ok(mensagemAvulsaAgendada.iaRespostaAgendadaEm instanceof Date);
    assert.equal(mensagemAvulsaAgendada.iaRespostaTentativas, 0);
    await db.conversaAvulsa.create({ data: {
      id: `${prefixo}-avulsa-lida`, jid: `${prefixo}-lida@s.whatsapp.net`, naoLidas: 0,
    } });
    assert.equal(await db.conversaAvulsa.count({ where: { id: { startsWith: prefixo }, naoLidas: { gt: 0 } } }), 1);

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
    for (const modelo of ["evento", "previa", "cobranca", "mensagemAvulsa", "conversaAvulsa", "gasto", "negocio", "config"]) {
      if (modelo === "config") await db.config.deleteMany({ where: { chave: `${prefixo}-config` } });
      else await db[modelo].deleteMany({ where: { id: { startsWith: prefixo } } });
    }
  }
});

test("papel de runtime não pode ignorar RLS nem administrar o banco", {
  skip: !process.env.SUPABASE_DATABASE_URL,
}, async () => {
  const client = new Client({ connectionString: process.env.SUPABASE_DATABASE_URL });
  await client.connect();
  try {
    const { rows: [role] } = await client.query(
      `SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls,
        has_schema_privilege('digibusca_runtime', 'public', 'CREATE') AS can_create_schema,
        has_table_privilege('digibusca_runtime', 'public.digibusca_records', 'TRUNCATE') AS can_truncate
       FROM pg_roles WHERE rolname = 'digibusca_runtime'`,
    );
    assert.ok(role, "o papel de runtime deve existir após aplicar o schema");
    assert.deepEqual(role, {
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolbypassrls: false,
      can_create_schema: false,
      can_truncate: false,
    });

    const { rows: [table] } = await client.query(
      `SELECT relrowsecurity, relforcerowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'digibusca_records'`,
    );
    assert.deepEqual(table, { relrowsecurity: true, relforcerowsecurity: true });

    const foreignId = `runtime-policy-other-${randomUUID()}`;
    await client.query(
      "INSERT INTO public.digibusca_records (model, id, data, workspace_id) VALUES ('runtime_check', $1, '{}'::jsonb, gen_random_uuid())",
      [foreignId],
    );
    await client.query("SET ROLE digibusca_runtime");
    try {
      await client.query("BEGIN");
      const id = `runtime-policy-${randomUUID()}`;
      await client.query(
        "INSERT INTO public.digibusca_records (model, id, data) VALUES ('runtime_check', $1, '{}'::jsonb)",
        [id],
      );
      await client.query("UPDATE public.digibusca_records SET data = '{\"ok\":true}'::jsonb WHERE model = 'runtime_check' AND id = $1", [id]);
      await client.query("DELETE FROM public.digibusca_records WHERE model = 'runtime_check' AND id = $1", [id]);

      const oculto = await client.query(
        "SELECT id FROM public.digibusca_records WHERE model = 'runtime_check' AND id = $1",
        [foreignId],
      );
      assert.equal(oculto.rowCount, 0, "RLS não deixa ler linhas de outro espaço");
      const alterado = await client.query(
        "UPDATE public.digibusca_records SET data = '{\"vazou\":true}'::jsonb WHERE model = 'runtime_check' AND id = $1 RETURNING id",
        [foreignId],
      );
      assert.equal(alterado.rowCount, 0, "RLS não deixa alterar linhas de outro espaço");
      const removido = await client.query(
        "DELETE FROM public.digibusca_records WHERE model = 'runtime_check' AND id = $1 RETURNING id",
        [foreignId],
      );
      assert.equal(removido.rowCount, 0, "RLS não deixa apagar linhas de outro espaço");

      const proprioId = `${id}-proprio`;
      await client.query(
        "INSERT INTO public.digibusca_records (model, id, data) VALUES ('runtime_check', $1, '{}'::jsonb)",
        [proprioId],
      );
      await client.query("SAVEPOINT trocar_espaco_probe");
      await assert.rejects(
        client.query(
          "UPDATE public.digibusca_records SET workspace_id = gen_random_uuid() WHERE model = 'runtime_check' AND id = $1",
          [proprioId],
        ),
        /row-level security/i,
      );
      await client.query("ROLLBACK TO SAVEPOINT trocar_espaco_probe");

      await client.query("SAVEPOINT workspace_probe");
      await assert.rejects(
        client.query(
          "INSERT INTO public.digibusca_records (model, id, data, workspace_id) VALUES ('runtime_check', $1, '{}'::jsonb, gen_random_uuid())",
          [id],
        ),
        /row-level security/i,
      );
      await client.query("ROLLBACK TO SAVEPOINT workspace_probe");

      await client.query("SAVEPOINT owner_probe");
      await client.query(
        "INSERT INTO public.digibusca_records (model, id, data) VALUES ('usuario', $1, '{}'::jsonb)",
        [id],
      );
      await assert.rejects(
        client.query(
          "INSERT INTO public.digibusca_records (model, id, data) VALUES ('usuario', $1, '{}'::jsonb)",
          [id + "-second"],
        ),
        { code: "23505", constraint: "digibusca_workspace_owner_uidx" },
      );
      await client.query("ROLLBACK TO SAVEPOINT owner_probe");
      await client.query("ROLLBACK");

      await assert.rejects(
        client.query("CREATE TABLE public.digibusca_runtime_forbidden_probe (id integer)"),
        /permission denied/i,
      );
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      await client.query("RESET ROLE");
      await client.query(
        "DELETE FROM public.digibusca_records WHERE model = 'runtime_check' AND id = $1",
        [foreignId],
      );
    }
  } finally {
    await client.end();
  }
});
