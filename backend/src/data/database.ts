import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { Pool, type PoolClient, type QueryResultRow } from "pg";

import type { ClienteDados, ClienteAplicacao, ConsultaDados, ModelosDados, NomeModelo, Skill } from "@/backend/domain/models";
import { whereDaRelacao } from "./relationWhere.js";

type Registro = { docId: string; dados: Record<string, unknown> };
type Contexto = { client?: PoolClient };

const MODELOS = [
  "usuario", "tokenSenha", "config", "negocio", "evento", "modelo", "previa",
  "itemListaNegra", "skill", "chaveApi", "cobranca", "conversaAvulsa",
  "mensagemAvulsa", "gasto",
] as const satisfies readonly NomeModelo[];

const CAMPOS_IDENTIDADE: Partial<Record<NomeModelo, string>> = {
  tokenSenha: "hash",
  evento: "externoId",
  modelo: "slug",
  previa: "slug",
  skill: "slug",
  chaveApi: "hash",
  cobranca: "token",
  conversaAvulsa: "jid",
  mensagemAvulsa: "externoId",
};

const CAMPOS_UNICOS: Partial<Record<NomeModelo, string[]>> = {
  usuario: ["email"],
  tokenSenha: ["hash"],
  evento: ["externoId"],
  modelo: ["slug"],
  previa: ["slug"],
  itemListaNegra: ["tipo_termo"],
  skill: ["slug"],
  chaveApi: ["hash"],
  cobranca: ["token"],
  conversaAvulsa: ["jid"],
  mensagemAvulsa: ["externoId"],
};

const CAMPOS_DATA: Partial<Record<NomeModelo, string[]>> = {
  usuario: ["criadoEm"],
  tokenSenha: ["expiraEm", "usadoEm"],
  config: ["atualizadoEm"],
  negocio: ["etapaEm", "prospeccaoRetomarEm", "prospeccaoEmAndamentoEm", "prospeccaoIniciadaEm", "contatadoEm", "criadoEm", "atualizadoEm"],
  evento: ["lidaEm", "criadoEm", "iaRespostaAgendadaEm", "iaRespostaIniciadaEm"],
  modelo: ["criadoEm", "atualizadoEm"],
  previa: ["vistaEm", "criadoEm", "expiraEm"],
  itemListaNegra: ["criadoEm"],
  skill: ["criadoEm", "atualizadoEm"],
  chaveApi: ["ultimoUsoEm", "criadoEm"],
  cobranca: ["criadoEm", "pagaEm", "expiraEm"],
  conversaAvulsa: ["ultimaEm", "criadoEm"],
  mensagemAvulsa: ["criadoEm", "iaRespostaAgendadaEm", "iaRespostaIniciadaEm"],
  gasto: ["criadoEm"],
};

const CAMPOS_NUMERICOS: Partial<Record<NomeModelo, string[]>> = {
  usuario: ["versaoSessao"],
  negocio: ["nota", "avaliacoes", "valorFechado"],
  evento: ["tokens", "iaRespostaTentativas"],
  mensagemAvulsa: ["iaRespostaTentativas"],
  previa: ["visitas"],
  chaveApi: ["chamadas"],
  cobranca: ["valor", "parcelasSemJuros"],
  conversaAvulsa: ["naoLidas"],
  gasto: ["tokensEntrada", "tokensSaida", "segundos", "caracteres", "custoMicro"],
};

const RELACOES: Partial<Record<NomeModelo, Record<string, { modelo: NomeModelo; chave: string; varios?: boolean }>>> = {
  usuario: { tokens: { modelo: "tokenSenha", chave: "usuarioId", varios: true } },
  negocio: {
    eventos: { modelo: "evento", chave: "negocioId", varios: true },
    previas: { modelo: "previa", chave: "negocioId", varios: true },
    cobrancas: { modelo: "cobranca", chave: "negocioId", varios: true },
  },
  evento: { negocio: { modelo: "negocio", chave: "negocioId" } },
  modelo: { previas: { modelo: "previa", chave: "modeloId", varios: true } },
  previa: { modelo: { modelo: "modelo", chave: "modeloId" }, negocio: { modelo: "negocio", chave: "negocioId" } },
  cobranca: { negocio: { modelo: "negocio", chave: "negocioId" } },
  conversaAvulsa: { mensagens: { modelo: "mensagemAvulsa", chave: "conversaId", varios: true } },
};

const OPERADORES_WHERE = new Set(["equals", "in", "notIn", "not", "lt", "lte", "gt", "gte", "contains", "startsWith"]);
let pool: Pool | undefined;
let schemaPronto: Promise<void> | undefined;

function obterPool() {
  if (pool) return pool;
  const connectionString = process.env.SUPABASE_DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("SUPABASE_DATABASE_URL não está configurada. Adicione a conexão PostgreSQL do Supabase ao ambiente do DigiBusca.");
  }
  const maxConfigurado = Number(process.env.SUPABASE_POOL_MAX || 4);
  const max = Number.isInteger(maxConfigurado) && maxConfigurado > 0 && maxConfigurado <= 20 ? maxConfigurado : 4;
  pool = new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });
  pool.on("error", (falha) => console.error("[supabase] conexão ociosa falhou:", falha.message));
  return pool;
}

async function garantirSchema() {
  if (process.env.SUPABASE_SCHEMA_AUTO_APPLY?.trim().toLowerCase() === "false") return;
  if (!schemaPronto) {
    schemaPronto = (async () => {
      const raiz = process.env.DIGIBUSCA_ROOT || process.cwd();
      const sql = await readFile(path.join(raiz, "database", "schema.sql"), "utf8");
      await obterPool().query(sql);
    })().catch((falha) => {
      schemaPronto = undefined;
      throw falha;
    });
  }
  await schemaPronto;
}

async function consultar<T extends QueryResultRow = QueryResultRow>(sql: string, valores: unknown[] = [], contexto: Contexto = {}) {
  await garantirSchema();
  return (contexto.client ?? obterPool()).query<T>(sql, valores);
}

async function emTransacao<T>(contexto: Contexto, trabalho: (ctx: Contexto) => Promise<T>): Promise<T> {
  if (contexto.client) return trabalho(contexto);
  await garantirSchema();
  const client = await obterPool().connect();
  try {
    await client.query("BEGIN");
    const resultado = await trabalho({ client });
    await client.query("COMMIT");
    return resultado;
  } catch (falha) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw falha;
  } finally {
    client.release();
  }
}

function isObjeto(valor: unknown): valor is Record<string, unknown> {
  return !!valor && typeof valor === "object" && !Array.isArray(valor) && !(valor instanceof Date);
}

function serializar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(serializar);
  if (isObjeto(valor)) return Object.fromEntries(Object.entries(valor).filter(([, item]) => item !== undefined).map(([chave, item]) => [chave, serializar(item)]));
  return valor;
}

function dataDoRegistro(modelo: NomeModelo, valor: Record<string, unknown>) {
  const dados = { ...valor };
  for (const campo of CAMPOS_DATA[modelo] ?? []) {
    const item = dados[campo];
    if (typeof item === "string" || typeof item === "number") {
      const data = new Date(item);
      if (!Number.isNaN(data.getTime())) dados[campo] = data;
    }
  }
  return dados;
}

function hashId(valor: unknown) {
  return createHash("sha256").update(JSON.stringify(valor)).digest("hex");
}

function docIdDaIdentidade(modelo: NomeModelo, registro: Record<string, unknown>) {
  if (modelo === "config") return `c_${hashId(registro.chave)}`;
  if (modelo === "itemListaNegra") return `u_${hashId([registro.tipo, registro.termo])}`;
  const campo = CAMPOS_IDENTIDADE[modelo];
  const valor = campo ? registro[campo] : null;
  return valor === null || valor === undefined ? null : `u_${hashId(valor)}`;
}

function valoresPadrao(modelo: NomeModelo, dados: Record<string, unknown>, id: string) {
  const agora = new Date();
  const padroes: Partial<Record<NomeModelo, Record<string, unknown>>> = {
    usuario: { versaoSessao: 1, criadoEm: agora },
    tokenSenha: { usadoEm: null },
    config: { atualizadoEm: agora },
    negocio: { whatsapp: null, telefone: null, cidade: null, categoria: null, endereco: null, site: null, instagram: null, nota: null, avaliacoes: null, linkMaps: null, placeId: null, foto: null, origem: "manual", etapa: "ENCONTRADO", etapaEm: null, valorFechado: null, motivoDescarte: null, observacoes: null, whatsappJid: null, semWhatsapp: false, respostaAutomatica: false, conversaPausada: false, naoContatar: false, prospeccaoAviso: null, prospeccaoRetomarEm: null, prospeccaoEmAndamento: false, prospeccaoEmAndamentoEm: null, prospeccaoIniciadaEm: null, contatadoEm: null, criadoEm: agora, atualizadoEm: agora },
    evento: { externoId: null, porAgente: false, automatica: false, agenteNome: null, midia: null, midiaArquivo: null, transcricao: null, porIa: false, tokens: null, lidaEm: null, criadoEm: agora, iaRespostaEstado: null, iaRespostaAgendadaEm: null, iaRespostaIniciadaEm: null, iaRespostaTentativas: 0, iaRespostaErro: null },
    modelo: { trocas: "[]", exemplo: "{}", ativo: true, criadoEm: agora, atualizadoEm: agora },
    previa: { valores: "{}", status: "RASCUNHO", visitas: 0, vistaEm: null, criadoEm: agora },
    itemListaNegra: { tipo: "PALAVRA", substituicao: null, motivo: null, ativo: true, criadoEm: agora },
    skill: { referencias: "[]", ativa: true, origem: "painel", fonte: null, criadoEm: agora, atualizadoEm: agora },
    chaveApi: { ativa: true, ultimoUsoEm: null, chamadas: 0, criadoEm: agora },
    cobranca: { descricao: null, email: null, nomeCliente: null, parcelasSemJuros: 0, pedirEnderecoEntrega: false, status: "ABERTA", externoId: null, urlPagamento: null, pixCopiaCola: null, negocioId: null, agenteNome: null, criadoEm: agora, pagaEm: null },
    conversaAvulsa: { telefone: null, nome: null, naoLidas: 0, conversaPausada: false, ultimaEm: agora, criadoEm: agora },
    mensagemAvulsa: { externoId: null, deMim: false, midia: null, midiaArquivo: null, transcricao: null, automatica: false, criadoEm: agora, iaRespostaEstado: null, iaRespostaAgendadaEm: null, iaRespostaIniciadaEm: null, iaRespostaTentativas: 0, iaRespostaErro: null },
    gasto: { modelo: null, tokensEntrada: 0, tokensSaida: 0, segundos: null, caracteres: null, custoMicro: 0, estimado: false, semPreco: false, negocioId: null, chaveId: null, agenteNome: null, descricao: null, criadoEm: agora },
  };
  const resultado = { ...(padroes[modelo] ?? {}), ...dados };
  if (modelo !== "config") resultado.id = id;
  if ("atualizadoEm" in resultado && dados.atualizadoEm === undefined) resultado.atualizadoEm = agora;
  return resultado;
}

function normalizarWhere(where: Record<string, unknown> = {}): Record<string, unknown> {
  const resultado: Record<string, unknown> = {};
  for (const [campo, valor] of Object.entries(where)) {
    if (campo === "tipo_termo" && isObjeto(valor)) Object.assign(resultado, valor);
    else if ((campo === "OR" || campo === "AND" || campo === "NOT") && Array.isArray(valor)) {
      resultado[campo] = valor.map((parte) => normalizarWhere(parte as Record<string, unknown>));
    } else resultado[campo] = valor;
  }
  return resultado;
}

function corresponde(documento: Record<string, unknown>, where: Record<string, unknown>): boolean {
  for (const [campo, esperado] of Object.entries(where)) {
    if (campo === "OR") {
      if (!Array.isArray(esperado) || !esperado.some((ramo) => corresponde(documento, normalizarWhere(ramo as Record<string, unknown>)))) return false;
      continue;
    }
    if (campo === "AND") {
      const partes = Array.isArray(esperado) ? esperado : [esperado];
      if (!partes.every((parte) => corresponde(documento, normalizarWhere(parte as Record<string, unknown>)))) return false;
      continue;
    }
    if (campo === "NOT") {
      const partes = Array.isArray(esperado) ? esperado : [esperado];
      if (partes.some((parte) => corresponde(documento, normalizarWhere(parte as Record<string, unknown>)))) return false;
      continue;
    }
    const atual = campo.split(".").reduce<unknown>((valor, parte) => (isObjeto(valor) ? valor[parte] : undefined), documento);
    const comparar = (a: unknown, b: unknown) => {
      const x = a instanceof Date ? a.getTime() : a;
      const y = b instanceof Date ? b.getTime() : b;
      if (x === y || (x == null && y == null)) return 0;
      if (x == null) return -1;
      if (y == null) return 1;
      return (x as string | number) < (y as string | number) ? -1 : 1;
    };
    if (!isObjeto(esperado) || !Object.keys(esperado).some((op) => OPERADORES_WHERE.has(op))) {
      if (comparar(atual, esperado) !== 0) return false;
      continue;
    }
    for (const [operador, valor] of Object.entries(esperado)) {
      if (operador === "equals" && comparar(atual, valor) !== 0) return false;
      if (operador === "in" && (!Array.isArray(valor) || !valor.some((opcao) => comparar(atual, opcao) === 0))) return false;
      if (operador === "notIn" && Array.isArray(valor) && valor.some((opcao) => comparar(atual, opcao) === 0)) return false;
      if (operador === "not" && (isObjeto(valor) ? corresponde({ valor: atual }, { valor }) : comparar(atual, valor) === 0)) return false;
      if (operador === "lt" && comparar(atual, valor) >= 0) return false;
      if (operador === "lte" && comparar(atual, valor) > 0) return false;
      if (operador === "gt" && comparar(atual, valor) <= 0) return false;
      if (operador === "gte" && comparar(atual, valor) < 0) return false;
      if (operador === "contains" && !String(atual ?? "").toLocaleLowerCase().includes(String(valor).toLocaleLowerCase())) return false;
      if (operador === "startsWith" && !String(atual ?? "").startsWith(String(valor))) return false;
    }
  }
  return true;
}

function adicionarParametro(valores: unknown[], valor: unknown) {
  valores.push(valor instanceof Date ? JSON.stringify(valor.toISOString()) : JSON.stringify(serializar(valor)));
  return `$${valores.length}::jsonb`;
}

function expressaoCampo(campo: string, valores: unknown[], modelo: NomeModelo): string {
  valores.push(campo.split("."));
  return `(r.data #> $${valores.length}::text[])`;
}

function compilarCampo(campo: string, filtro: unknown, valores: unknown[], modelo: NomeModelo): string {
  const buscaTexto = isObjeto(filtro) && Object.keys(filtro).some((op) => op === "contains" || op === "startsWith");
  const expressao = () => buscaTexto ? expressaoTexto(campo, valores, modelo) : expressaoCampo(campo, valores, modelo);
  const parametro = (valor: unknown) => adicionarParametro(valores, valor);
  if (isObjeto(filtro) && Object.keys(filtro).some((op) => OPERADORES_WHERE.has(op))) {
    const partes: string[] = [];
    for (const [operador, valor] of Object.entries(filtro)) {
      if (!OPERADORES_WHERE.has(operador)) continue;
      if (operador === "equals") {
        const campoSql = expressao();
        const p = parametro(valor);
        partes.push(valor === null ? `(${campoSql} IS NULL OR ${campoSql} = ${p})` : `${campoSql} = ${p}`);
      } else if (operador === "in" || operador === "notIn") {
        if (!Array.isArray(valor) || !valor.length) {
          partes.push(operador === "in" ? "FALSE" : "TRUE");
          continue;
        }
        const campoSql = expressao();
        const comparacoes = valor.map((item) => `${campoSql} IS NOT DISTINCT FROM ${parametro(item)}`);
        partes.push(operador === "in" ? `(${comparacoes.join(" OR ")})` : `NOT (${comparacoes.join(" OR ")})`);
      } else if (operador === "not") {
        partes.push(`NOT (${compilarCampo(campo, valor, valores, modelo)})`);
      } else if (["lt", "lte", "gt", "gte"].includes(operador)) {
        const op = ({ lt: "<", lte: "<=", gt: ">", gte: ">=" } as const)[operador as "lt" | "lte" | "gt" | "gte"];
        partes.push(`${expressao()} ${op} ${parametro(valor)}`);
      } else if (operador === "contains" || operador === "startsWith") {
        const campoSql = expressao();
        valores.push(operador === "contains"
          ? `%${String(valor).replace(/[\\%_]/g, "\\$&")}%`
          : `${String(valor).replace(/[\\%_]/g, "\\$&")}%`);
        const p = `$${valores.length}`;
        partes.push(operador === "contains"
          ? `LOWER(${campoSql}) LIKE LOWER(${p}) ESCAPE '\\'`
          : `${campoSql} LIKE ${p} ESCAPE '\\'`);
      }
    }
    return partes.length ? `(${partes.join(" AND ")})` : "TRUE";
  }
  const p = parametro(filtro);
  const campoSql = expressao();
  return filtro === null ? `(${campoSql} IS NULL OR ${campoSql} = ${p})` : `${campoSql} = ${p}`;
}

export function compilarWhere(whereOriginal: Record<string, unknown>, valores: unknown[], modelo: NomeModelo): string {
  const where = normalizarWhere(whereOriginal);
  const partes: string[] = [];
  for (const [campo, filtro] of Object.entries(where)) {
    if (campo === "OR" || campo === "AND" || campo === "NOT") {
      const filhos = Array.isArray(filtro) ? filtro : [filtro];
      if (!filhos.length) {
        partes.push(campo === "OR" ? "FALSE" : "TRUE");
        continue;
      }
      const operador = campo === "OR" ? " OR " : " AND ";
      const expr = filhos.map((parte) => `(${compilarWhere(parte as Record<string, unknown>, valores, modelo)})`).join(operador);
      partes.push(campo === "NOT" ? `NOT (${expr})` : `(${expr})`);
    } else partes.push(compilarCampo(campo, filtro, valores, modelo));
  }
  return partes.length ? partes.join(" AND ") : "TRUE";
}

function criteriosOrdem(ordem?: ConsultaDados["orderBy"]) {
  return Array.isArray(ordem) ? ordem : ordem ? [ordem] : [];
}

async function lerRegistros(modelo: NomeModelo, where: Record<string, unknown> = {}, contexto: Contexto = {}, opcoes?: ConsultaDados): Promise<Registro[]> {
  const valores: unknown[] = [modelo];
  const filtro = compilarWhere(where, valores, modelo);
  let sql = `SELECT r.id, r.data FROM public.digibusca_records r WHERE r.model = $1 AND ${filtro}`;
  const ordem: string[] = [];
  for (const criterio of criteriosOrdem(opcoes?.orderBy)) {
    for (const [campo, direcao] of Object.entries(criterio)) {
      if (direcao !== "asc" && direcao !== "desc") continue;
      const expr = expressaoTexto(campo, valores, modelo);
      const ordenado = CAMPOS_NUMERICOS[modelo]?.includes(campo) ? `NULLIF(${expr}, '')::numeric` : `${expr} COLLATE "C"`;
      ordem.push(`${ordenado} ${direcao.toUpperCase()} NULLS ${direcao === "asc" ? "FIRST" : "LAST"}`);
    }
  }
  if (ordem.length) sql += ` ORDER BY ${ordem.join(", ")}`;
  const podePaginar = !opcoes?.distinct?.length && (typeof opcoes?.take === "number" || typeof opcoes?.skip === "number");
  if (podePaginar) {
    if (typeof opcoes?.take === "number" && opcoes.take >= 0) {
      valores.push(opcoes.take + Math.max(0, opcoes.skip ?? 0));
      sql += ` LIMIT $${valores.length}`;
    }
  }
  if (contexto.client) sql += " FOR UPDATE";
  const resultado = await consultar<{ id: string; data: Record<string, unknown> }>(sql, valores, contexto);
  const dados = resultado.rows.map((linha) => ({ docId: linha.id, dados: dataDoRegistro(modelo, linha.data) }));
  return dados.filter((registro) => corresponde(registro.dados, normalizarWhere(where)));
}

function valorCampo(documento: Record<string, unknown>, caminho: string) {
  return caminho.split(".").reduce<unknown>((atual, parte) => (isObjeto(atual) ? atual[parte] : undefined), documento);
}

function comparar(a: unknown, b: unknown): number {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (x === y || (x == null && y == null)) return 0;
  if (x == null) return -1;
  if (y == null) return 1;
  return (x as string | number) < (y as string | number) ? -1 : 1;
}

function ordenar<T extends Record<string, unknown>>(itens: T[], ordem?: ConsultaDados["orderBy"]) {
  const criterios = criteriosOrdem(ordem);
  if (!criterios.length) return itens;
  return [...itens].sort((a, b) => {
    for (const criterio of criterios) {
      for (const [campo, direcao] of Object.entries(criterio)) {
        const resultado = comparar(valorCampo(a, campo), valorCampo(b, campo));
        if (resultado) return resultado * (direcao === "desc" ? -1 : 1);
      }
    }
    return 0;
  });
}

function opcoesRelacao(opcoes: unknown): Record<string, unknown> {
  return opcoes === true ? {} : (isObjeto(opcoes) ? opcoes : {});
}

function projetar(documento: Record<string, unknown>, select: Record<string, unknown> | undefined, modelo: NomeModelo) {
  if (!select) return { ...documento };
  const relacoes = RELACOES[modelo] ?? {};
  return Object.fromEntries(Object.entries(select)
    .filter(([campo, ativo]) => ativo === true || (campo === "_count" && isObjeto(ativo) && documento._count !== undefined) || (!!relacoes[campo] && isObjeto(ativo) && documento[campo] !== undefined))
    .map(([campo]) => [campo, documento[campo]]));
}

function relacoesSelecionadas(modelo: NomeModelo, select?: Record<string, unknown>) {
  if (!select) return {};
  const relacoes = RELACOES[modelo] ?? {};
  return Object.fromEntries(Object.entries(select).filter(([nome, opcoes]) => relacoes[nome] && (opcoes === true || isObjeto(opcoes))));
}

async function incluirRelacoes(modelo: NomeModelo, itens: Record<string, unknown>[], include: Record<string, unknown> | undefined, contexto: Contexto): Promise<Record<string, unknown>[]> {
  if (!include || !itens.length) return itens;
  const saida = itens.map((item) => ({ ...item }));
  const relacoes = RELACOES[modelo] ?? {};
  for (const [nome, opcoesRaw] of Object.entries(include)) {
    if (opcoesRaw === false || opcoesRaw === null || opcoesRaw === undefined) continue;
    const opcoes = opcoesRelacao(opcoesRaw);
    if (nome === "_count") {
      const selecionados = (opcoes.select as Record<string, unknown> | undefined) ?? {};
      for (const item of saida) {
        const contagens: Record<string, number> = {};
        for (const [nomeRelacao, ativo] of Object.entries(selecionados)) {
          if (!ativo) continue;
          const relacao = relacoes[nomeRelacao];
          if (!relacao) continue;
          const filtro = isObjeto(ativo) && isObjeto(ativo.where) ? ativo.where as Record<string, unknown> : {};
          contagens[nomeRelacao] = (await lerRegistros(relacao.modelo, { ...filtro, [relacao.chave]: item.id }, contexto)).length;
        }
        item._count = contagens;
      }
      continue;
    }
    const relacao = relacoes[nome];
    if (!relacao) continue;
    for (const item of saida) {
      const filtro = isObjeto(opcoes.where) ? opcoes.where as Record<string, unknown> : {};
      const where = whereDaRelacao(relacao, item, filtro);
      const filhos = where && opcoes.take !== 0 ? await lerRegistros(relacao.modelo, where, contexto, {
        orderBy: opcoes.orderBy as ConsultaDados["orderBy"],
        skip: typeof opcoes.skip === "number" ? opcoes.skip : undefined,
        take: typeof opcoes.take === "number" ? opcoes.take : undefined,
      }) : [];
      let documentos = ordenar(filhos.map((filho) => ({ ...filho.dados })), opcoes.orderBy as ConsultaDados["orderBy"]);
      if (typeof opcoes.skip === "number") documentos = documentos.slice(opcoes.skip);
      if (typeof opcoes.take === "number") documentos = documentos.slice(0, opcoes.take);
      const select = opcoes.select as Record<string, unknown> | undefined;
      const nested = { ...relacoesSelecionadas(relacao.modelo, select), ...(opcoes.include as Record<string, unknown> | undefined) };
      documentos = await incluirRelacoes(relacao.modelo, documentos, nested, contexto);
      documentos = documentos.map((documento) => projetar(documento, select, relacao.modelo));
      item[nome] = relacao.varios ? documentos : documentos[0] ?? null;
    }
  }
  return saida;
}

async function buscar(modelo: NomeModelo, args: ConsultaDados = {}, contexto: Contexto = {}): Promise<Record<string, unknown>[]> {
  if (args.take === 0) return [];
  let documentos = (await lerRegistros(modelo, args.where as Record<string, unknown> | undefined, contexto, args)).map((registro) => ({ ...registro.dados }));
  documentos = ordenar(documentos, args.orderBy);
  if (args.distinct?.length) {
    const vistos = new Set<string>();
    documentos = documentos.filter((documento) => {
      const chave = JSON.stringify(args.distinct!.map((campo) => documento[campo]));
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
  }
  if (args.skip && !args.distinct?.length) documentos = documentos.slice(args.skip);
  if (typeof args.take === "number") documentos = documentos.slice(0, args.take);
  const select = args.select as Record<string, unknown> | undefined;
  const included = { ...relacoesSelecionadas(modelo, select), ...(args.include as Record<string, unknown> | undefined) };
  const selectedCount = select?._count;
  if (selectedCount && !included._count) included._count = selectedCount;
  const itens = await incluirRelacoes(modelo, documentos, included, contexto);
  return itens.map((documento) => projetar(documento, select, modelo));
}

function atualizarDados(atuais: Record<string, unknown>, mudancas: Record<string, unknown>) {
  const novo = { ...atuais };
  for (const [campo, valor] of Object.entries(mudancas)) {
    if (valor === undefined) continue;
    if (isObjeto(valor) && "increment" in valor) novo[campo] = Number(atuais[campo] ?? 0) + Number(valor.increment);
    else if (isObjeto(valor) && "decrement" in valor) novo[campo] = Number(atuais[campo] ?? 0) - Number(valor.decrement);
    else if (isObjeto(valor) && "set" in valor) novo[campo] = valor.set;
    else novo[campo] = valor;
  }
  if ("atualizadoEm" in atuais && mudancas.atualizadoEm === undefined) novo.atualizadoEm = new Date();
  return serializar(novo) as Record<string, unknown>;
}

function whereDoRegistro(modelo: NomeModelo, documento: Record<string, unknown>) {
  return modelo === "config" ? { chave: documento.chave } : { id: documento.id };
}

function erroDuplicado(modelo: NomeModelo, falha: unknown): never {
  if (isObjeto(falha) && falha.code === "23505") {
    throw new Error(`Já existe um registro de ${modelo} com um identificador ou campo único igual.`);
  }
  throw falha;
}

async function salvar(modelo: NomeModelo, id: string, dados: Record<string, unknown>, modo: "insert" | "update" = "update", contexto: Contexto = {}) {
  const serializados = serializar(dados);
  try {
    if (modo === "insert") {
      await consultar("INSERT INTO public.digibusca_records (model, id, data) VALUES ($1, $2, $3::jsonb)", [modelo, id, JSON.stringify(serializados)], contexto);
    } else {
      await consultar("UPDATE public.digibusca_records SET data = $3::jsonb, updated_at = now() WHERE model = $1 AND id = $2", [modelo, id, JSON.stringify(serializados)], contexto);
    }
  } catch (falha) {
    erroDuplicado(modelo, falha);
  }
}

function expressaoAgrupada(campo: string, valores: unknown[], modelo: NomeModelo) {
  return expressaoCampo(campo, valores, modelo);
}

function expressaoTexto(campo: string, valores: unknown[], modelo: NomeModelo) {
  valores.push(campo.split("."));
  return `(r.data #>> $${valores.length}::text[])`;
}

function ordenarAgregados(orderBy: unknown, aliases: Map<string, string>, valores: unknown[], modelo: NomeModelo) {
  const partes: string[] = [];
  for (const criterio of criteriosOrdem(orderBy as ConsultaDados["orderBy"])) {
    for (const [campo, direcaoRaw] of Object.entries(criterio)) {
      let alias = aliases.get(campo);
      let direcao = direcaoRaw;
      if (isObjeto(direcaoRaw)) {
        const [operacao, sentido] = Object.entries(direcaoRaw)[0] ?? [];
        if (typeof operacao === "string") alias = aliases.get(`${campo}.${operacao}`);
        direcao = sentido;
      }
      if (alias && (direcao === "asc" || direcao === "desc")) partes.push(`${alias} ${String(direcao).toUpperCase()}`);
      else if (!alias && typeof direcao === "string") partes.push(`${expressaoAgrupada(campo, valores, modelo)} ${direcao === "desc" ? "DESC" : "ASC"}`);
    }
  }
  return partes;
}

async function agregarRegistros(modelo: NomeModelo, args: Record<string, any>, contexto: Contexto = {}) {
  const where: Record<string, unknown> = args.where ?? {};
  const valores: unknown[] = [modelo];
  const filtro = compilarWhere(where, valores, modelo);
  const selecoes: string[] = [];
  const aliases = new Map<string, string>();
  for (const operacao of ["_sum", "_avg", "_min", "_max"] as const) {
    for (const [campo, ativo] of Object.entries((args[operacao] ?? {}) as Record<string, unknown>)) {
      if (!ativo) continue;
      const alias = `agg_${selecoes.length}`;
      const campoTexto = expressaoTexto(campo, valores, modelo);
      const funcao = operacao === "_min" ? "MIN" : "MAX";
      const expr = operacao === "_sum" ? `SUM(NULLIF(${campoTexto}, '')::numeric)`
        : operacao === "_avg" ? `AVG(NULLIF(${campoTexto}, '')::numeric)`
          : CAMPOS_DATA[modelo]?.includes(campo) ? funcao + `(NULLIF(${campoTexto}, '')::timestamptz)`
            : CAMPOS_NUMERICOS[modelo]?.includes(campo) ? funcao + `(NULLIF(${campoTexto}, '')::numeric)`
              : funcao + `(${campoTexto})`;
      selecoes.push(`${expr} AS ${alias}`);
      aliases.set(`${operacao}.${campo}`, alias);
      aliases.set(campo, alias);
    }
  }
  if (args._count?._all) {
    const alias = `agg_${selecoes.length}`;
    selecoes.push(`COUNT(*)::bigint AS ${alias}`);
    aliases.set("_count._all", alias);
    aliases.set("_count", alias);
  }
  if (!selecoes.length) return {};
  const rows = await consultar<Record<string, unknown>>(
    `SELECT ${selecoes.join(", ")} FROM public.digibusca_records r WHERE r.model = $1 AND ${filtro}`,
    valores,
    contexto,
  );
  const linha = rows.rows[0] ?? {};
  const resultado: Record<string, Record<string, unknown>> = {};
  for (const operacao of ["_sum", "_avg", "_min", "_max"] as const) {
    const campos = args[operacao] as Record<string, boolean> | undefined;
    if (!campos) continue;
    resultado[operacao] = {};
    for (const [campo, ativo] of Object.entries(campos)) {
      if (!ativo) continue;
      const valor = linha[aliases.get(`${operacao}.${campo}`) ?? ""];
      if (valor === null || valor === undefined) resultado[operacao][campo] = null;
      else if (["_min", "_max"].includes(operacao) && CAMPOS_DATA[modelo]?.includes(campo)) {
        resultado[operacao][campo] = valor instanceof Date ? valor : new Date(String(valor));
      } else if (["_min", "_max"].includes(operacao) && !CAMPOS_NUMERICOS[modelo]?.includes(campo)) {
        resultado[operacao][campo] = String(valor);
      } else resultado[operacao][campo] = Number(valor);
    }
  }
  if (args._count) resultado._count = { _all: Number(linha[aliases.get("_count._all") ?? ""] ?? 0) };
  return resultado;
}

async function agruparRegistros(modelo: NomeModelo, args: Record<string, any>, contexto: Contexto = {}) {
  const campos = args.by as string[];
  const valores: unknown[] = [modelo];
  const filtro = compilarWhere(args.where ?? {}, valores, modelo);
  const grupos = campos.map((campo, indice) => {
    const expressao = expressaoAgrupada(campo, valores, modelo);
    return { campo, expressao, alias: `g_${indice}` };
  });
  const camposAgregados: { operacao: string; campo: string; alias: string }[] = [];
  const selecionados = grupos.map(({ expressao, alias }) => `${expressao} AS ${alias}`);
  for (const operacao of ["_sum", "_avg"] as const) {
    for (const [campo, ativo] of Object.entries((args[operacao] ?? {}) as Record<string, unknown>)) {
      if (!ativo) continue;
      const texto = expressaoTexto(campo, valores, modelo);
      const alias = `g_${grupos.length + camposAgregados.length}`;
      selecionados.push(`${operacao === "_sum" ? "SUM" : "AVG"}(NULLIF(${texto}, '')::numeric) AS ${alias}`);
      camposAgregados.push({ operacao, campo, alias });
    }
  }
  if (args._count?._all) {
    const alias = `g_${grupos.length + camposAgregados.length}`;
    selecionados.push(`COUNT(*)::bigint AS ${alias}`);
    camposAgregados.push({ operacao: "_count", campo: "_all", alias });
  }
  if (!selecionados.length) return [];
  const aliases = new Map<string, string>();
  grupos.forEach(({ campo, alias }) => aliases.set(campo, alias));
  camposAgregados.forEach(({ operacao, campo, alias }) => aliases.set(`${operacao}.${campo}`, alias));
  const ordem = ordenarAgregados(args.orderBy, aliases, valores, modelo);
  let sql = `SELECT ${selecionados.join(", ")} FROM public.digibusca_records r WHERE r.model = $1 AND ${filtro}`;
  if (grupos.length) sql += ` GROUP BY ${grupos.map(({ expressao }) => expressao).join(", ")}`;
  if (ordem.length) sql += ` ORDER BY ${ordem.join(", ")}`;
  if (typeof args.take === "number" && args.take >= 0) {
    valores.push(args.take);
    sql += ` LIMIT $${valores.length}`;
  }
  const consulta = await consultar<Record<string, unknown>>(sql, valores, contexto);
  return consulta.rows.map((linha) => {
    const resultado: Record<string, unknown> = {};
    for (const { campo, alias } of grupos) {
      const valor = linha[alias];
      resultado[campo] = valor === null || valor === undefined ? null : dataDoRegistro(modelo, { [campo]: valor })[campo];
    }
    for (const { operacao, campo, alias } of camposAgregados) {
      const valorBruto = linha[alias];
      const valor = valorBruto === null || valorBruto === undefined ? null : Number(valorBruto);
      if (operacao === "_count") resultado._count = { _all: valor ?? 0 };
      else {
        const agregado = (resultado[operacao] as Record<string, unknown> | undefined) ?? {};
        agregado[campo] = valor;
        resultado[operacao] = agregado;
      }
    }
    return resultado;
  });
}

function erroCampoUnico(modelo: NomeModelo, campo: string) {
  throw new Error(`Já existe um registro de ${modelo} com ${campo} igual.`);
}

function construirCliente(contexto: Contexto = {}): ClienteDados {
  const cliente = {} as ClienteDados;
  for (const modelo of MODELOS) {
    const delegado = {} as Record<string, any>;
    delegado.findMany = ((args: ConsultaDados = {}) => buscar(modelo, args, contexto)) as never;
    delegado.findFirst = (async (args: ConsultaDados = {}) => (await buscar(modelo, { ...args, take: 1 }, contexto))[0] ?? null) as never;
    delegado.findUnique = (async (args: ConsultaDados & { where: Record<string, unknown> }) => {
      const registros = await lerRegistros(modelo, args.where, contexto);
      if (!registros.length) return null;
      return (await buscar(modelo, { ...args, where: whereDoRegistro(modelo, registros[0].dados) }, contexto))[0] ?? null;
    }) as never;
    delegado.findUniqueOrThrow = (async (args: ConsultaDados & { where: Record<string, unknown> }) => {
      const registro = await delegado.findUnique(args);
      if (!registro) throw new Error(`${modelo} não encontrado.`);
      return registro;
    }) as never;
    delegado.create = async ({ data, select, include }: { data: Record<string, unknown>; select?: Record<string, unknown>; include?: Record<string, unknown> }) => emTransacao(contexto, async (ctx) => {
      const id = String(data.id ?? docIdDaIdentidade(modelo, data) ?? randomUUID().replace(/-/g, ""));
      const dados = dataDoRegistro(modelo, valoresPadrao(modelo, data, id));
      try {
        await salvar(modelo, id, dados, "insert", ctx);
      } catch (falha) {
        if (isObjeto(falha) && falha.code === "23505") erroDuplicado(modelo, falha);
        throw falha;
      }
      return (await buscar(modelo, { where: whereDoRegistro(modelo, dados), select, include }, ctx))[0];
    });
    delegado.update = async ({ where, data, select, include }: { where: Record<string, unknown>; data: Record<string, unknown>; select?: Record<string, unknown>; include?: Record<string, unknown> }) => emTransacao(contexto, async (ctx) => {
      const registro = (await lerRegistros(modelo, where, ctx))[0];
      if (!registro) throw new Error(`${modelo} não encontrado.`);
      for (const campo of CAMPOS_UNICOS[modelo] ?? []) {
        if (campo === "tipo_termo") continue;
        if (data[campo] === undefined || data[campo] === null || data[campo] === registro.dados[campo]) continue;
        const existentes = await lerRegistros(modelo, { [campo]: data[campo] }, ctx);
        if (existentes.some((linha) => linha.docId !== registro.docId)) erroCampoUnico(modelo, campo);
      }
      const atualizado = dataDoRegistro(modelo, atualizarDados(registro.dados, data));
      await salvar(modelo, registro.docId, atualizado, "update", ctx);
      return (await buscar(modelo, { where: whereDoRegistro(modelo, registro.dados), select, include }, ctx))[0];
    });
    delegado.updateMany = async ({ where = {}, data }: { where?: Record<string, unknown>; data: Record<string, unknown> }) => emTransacao(contexto, async (ctx) => {
      const registros = await lerRegistros(modelo, where, ctx);
      for (const registro of registros) await salvar(modelo, registro.docId, dataDoRegistro(modelo, atualizarDados(registro.dados, data)), "update", ctx);
      return { count: registros.length };
    });
    delegado.upsert = async ({ where, create, update, select, include }: { where: Record<string, unknown>; create: Record<string, unknown>; update: Record<string, unknown>; select?: Record<string, unknown>; include?: Record<string, unknown> }) => emTransacao(contexto, async (ctx) => {
      const registro = (await lerRegistros(modelo, where, ctx))[0];
      const contextoCliente = construirCliente(ctx);
      return registro
        ? (contextoCliente[modelo] as any).update({ where: whereDoRegistro(modelo, registro.dados), data: update, select, include })
        : (contextoCliente[modelo] as any).create({ data: create, select, include });
    });
    delegado.delete = async ({ where }: { where: Record<string, unknown> }) => emTransacao(contexto, async (ctx) => {
      const registro = (await lerRegistros(modelo, where, ctx))[0];
      if (!registro) throw new Error(`${modelo} não encontrado.`);
      const clienteContextual = construirCliente(ctx);
      if (modelo === "usuario") await clienteContextual.tokenSenha.deleteMany({ where: { usuarioId: registro.dados.id } });
      if (modelo === "negocio") {
        await clienteContextual.evento.deleteMany({ where: { negocioId: registro.dados.id } });
        await clienteContextual.previa.deleteMany({ where: { negocioId: registro.dados.id } });
        await clienteContextual.cobranca.updateMany({ where: { negocioId: registro.dados.id }, data: { negocioId: null } });
      }
      if (modelo === "modelo") await clienteContextual.previa.deleteMany({ where: { modeloId: registro.dados.id } });
      if (modelo === "conversaAvulsa") await clienteContextual.mensagemAvulsa.deleteMany({ where: { conversaId: registro.dados.id } });
      await consultar("DELETE FROM public.digibusca_records WHERE model = $1 AND id = $2", [modelo, registro.docId], ctx);
      return registro.dados as unknown as ModelosDados[typeof modelo];
    });
    delegado.deleteMany = async ({ where = {} }: { where?: Record<string, unknown> }) => emTransacao(contexto, async (ctx) => {
      const registros = await lerRegistros(modelo, where, ctx);
      if (registros.length) {
        const ids = registros.map((registro) => registro.docId);
        await consultar("DELETE FROM public.digibusca_records WHERE model = $1 AND id = ANY($2::text[])", [modelo, ids], ctx);
      }
      return { count: registros.length };
    });
    delegado.count = async ({ where = {} }: { where?: Record<string, unknown> } = {}) => {
      const valores: unknown[] = [modelo];
      const filtro = compilarWhere(where, valores, modelo);
      const resultado = await consultar<{ quantidade: string }>(`SELECT COUNT(*)::text AS quantidade FROM public.digibusca_records r WHERE r.model = $1 AND ${filtro}`, valores, contexto);
      return Number(resultado.rows[0]?.quantidade ?? 0);
    };
    delegado.aggregate = async (args: Record<string, unknown>) => agregarRegistros(modelo, args, contexto);
    delegado.groupBy = async (args: Record<string, unknown>) => agruparRegistros(modelo, args, contexto) as never;
    cliente[modelo] = delegado as never;
  }
  return cliente;
}

const base = construirCliente();

export const db: ClienteAplicacao = Object.assign(base, {
  $transaction<T>(trabalho: (tx: ClienteDados) => Promise<T>): Promise<T> {
    return emTransacao({}, (contexto) => trabalho(construirCliente(contexto)));
  },
});

/** Sincroniza skills do repositório sem sobrescrever as que foram editadas no painel. */
export async function sincronizarSkillsDoProjeto(skills: Pick<Skill, "slug" | "nome" | "descricao" | "conteudo" | "referencias" | "fonte">[]): Promise<number> {
  if (!skills.length) return 0;
  return emTransacao({}, async (contexto) => {
    const existentes = new Map((await lerRegistros("skill", {}, contexto)).map((registro) => [String(registro.dados.slug ?? ""), registro] as const));
    let total = 0;
    for (const skill of skills) {
      const existente = existentes.get(skill.slug);
      const anterior = existente?.dados ?? {};
      if (existente && anterior.origem !== "pasta") continue;
      const id = existente?.docId ?? docIdDaIdentidade("skill", { slug: skill.slug });
      if (!id) continue;
      const dados = valoresPadrao("skill", {
        ...anterior,
        ...skill,
        ativa: typeof anterior.ativa === "boolean" ? anterior.ativa : true,
        origem: "pasta",
        criadoEm: anterior.criadoEm ?? new Date(),
        atualizadoEm: new Date(),
      }, id);
      await salvar("skill", id, dados, existente ? "update" : "insert", contexto);
      total++;
    }
    return total;
  });
}

export async function testarConexaoSupabase() {
  const resultado = await consultar<{ ok: number }>("SELECT 1 AS ok");
  return resultado.rows[0]?.ok === 1;
}

export const nomeDoBanco = "Supabase Postgres";
