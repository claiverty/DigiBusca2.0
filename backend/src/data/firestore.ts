
import { createHash } from "node:crypto";

import { applicationDefault, getApps, initializeApp, type App } from "firebase-admin/app";
import { AggregateField, FieldValue, getFirestore, Timestamp, type DocumentData, type Firestore, type Query, type Transaction } from "firebase-admin/firestore";

import type { ClienteFirestore, ClienteDeDados, ConsultaFirestore, ModelosFirestore, NomeModeloFirestore, Skill } from "@/backend/domain/models";
import { whereDaRelacao } from "@/backend/data/firestoreRelationWhere.js";

type Registro = { docId: string; dados: DocumentData; fragmentos?: Record<string, number> };
type Escrita = { tipo: "set" | "delete"; dados?: DocumentData };
type Contexto = { transacao?: Transaction; escritas?: Map<string, Escrita> };

const COLECOES: Record<NomeModeloFirestore, string> = {
  usuario: "usuarios",
  tokenSenha: "tokensSenha",
  config: "configuracoes",
  negocio: "negocios",
  evento: "eventos",
  modelo: "modelos",
  previa: "previas",
  itemListaNegra: "itensListaNegra",
  skill: "skills",
  chaveApi: "chavesApi",
  cobranca: "cobrancas",
  conversaAvulsa: "conversasAvulsas",
  mensagemAvulsa: "mensagensAvulsas",
  gasto: "gastos",
};

const CAMPOS_FRAGMENTADOS: Partial<Record<NomeModeloFirestore, string[]>> = {
  modelo: ["html"],
  skill: ["conteudo", "referencias"],
};
const LIMITE_CAMPO_INLINE = 100_000;
const TAMANHO_FRAGMENTO = 100_000;

const CAMPOS_UNICOS: Partial<Record<NomeModeloFirestore, string[]>> = {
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

const CAMPO_IDENTIDADE: Partial<Record<NomeModeloFirestore, string>> = {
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

function hashId(valor: unknown) {
  return createHash("sha256").update(JSON.stringify(valor)).digest("hex");
}

export function obterFirebaseAdminApp(): App {
  const existente = getApps().find((app) => app.name === "[DEFAULT]");
  return existente ?? initializeApp({
    credential: applicationDefault(),
    ...(process.env.FIREBASE_PROJECT_ID?.trim() ? { projectId: process.env.FIREBASE_PROJECT_ID.trim() } : {}),
  });
}

function appFirestore(): Firestore {
  return getFirestore(obterFirebaseAdminApp());
}

function ref(modelo: NomeModeloFirestore, docId: string) {
  return appFirestore().collection(COLECOES[modelo]).doc(docId);
}

function docIdDaIdentidade(modelo: NomeModeloFirestore, registro: Record<string, unknown>) {
  if (modelo === "config") return `c_${hashId(registro.chave)}`;
  if (modelo === "itemListaNegra") return `u_${hashId([registro.tipo, registro.termo])}`;
  const campo = CAMPO_IDENTIDADE[modelo];
  const valor = campo ? registro[campo] : null;
  return valor === null || valor === undefined ? null : `u_${hashId(valor)}`;
}

function docIdDaConsulta(modelo: NomeModeloFirestore, where: Record<string, unknown> = {}) {
  if (typeof where.id === "string" && modelo !== "config") return where.id;
  if (modelo === "config" && typeof where.chave === "string") return docIdDaIdentidade(modelo, where);
  if (modelo === "itemListaNegra" && where.tipo_termo && typeof where.tipo_termo === "object") {
    const composto = where.tipo_termo as Record<string, unknown>;
    return docIdDaIdentidade(modelo, composto);
  }
  const campo = CAMPO_IDENTIDADE[modelo];
  if (campo && where[campo] !== undefined && where[campo] !== null && !isObjeto(where[campo])) {
    return docIdDaIdentidade(modelo, where);
  }
  return null;
}

function isObjeto(valor: unknown): valor is Record<string, unknown> {
  return !!valor && typeof valor === "object" && !Array.isArray(valor) && !(valor instanceof Date) && !(valor instanceof Timestamp);
}

function paraData(valor: unknown): unknown {
  if (valor instanceof Timestamp) return valor.toDate();
  if (Array.isArray(valor)) return valor.map(paraData);
  if (isObjeto(valor)) return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, paraData(item)]));
  return valor;
}

function paraFirestore(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(paraFirestore);
  if (isObjeto(valor)) return Object.fromEntries(Object.entries(valor).filter(([, item]) => item !== undefined).map(([chave, item]) => [chave, paraFirestore(item)]));
  return valor;
}

function chaveFragmento(modelo: NomeModeloFirestore, docId: string, campo: string, indice: number) {
  return `${COLECOES[modelo]}/${docId}/fragmentos/${campo}_${indice}`;
}

function prepararDocumento(modelo: NomeModeloFirestore, dados: DocumentData) {
  const armazenado = { ...dados };
  const fragmentos: Record<string, number> = {};
  const partes = new Map<string, string[]>();
  for (const campo of CAMPOS_FRAGMENTADOS[modelo] ?? []) {
    const valor = armazenado[campo];
    if (typeof valor !== "string" || valor.length <= LIMITE_CAMPO_INLINE) continue;
    const chunks: string[] = [];
    for (let inicio = 0; inicio < valor.length; inicio += TAMANHO_FRAGMENTO) chunks.push(valor.slice(inicio, inicio + TAMANHO_FRAGMENTO));
    fragmentos[campo] = chunks.length;
    partes.set(campo, chunks);
    delete armazenado[campo];
  }
  if (Object.keys(fragmentos).length) armazenado.__fragmentos = fragmentos;
  else delete armazenado.__fragmentos;
  return { armazenado: paraFirestore(armazenado) as DocumentData, fragmentos, partes };
}

async function persistirDocumento(
  modelo: NomeModeloFirestore,
  docId: string,
  dados: DocumentData,
  anteriores: Record<string, number> = {},
  contexto: Contexto = {},
  criar = false,
) {
  const preparado = prepararDocumento(modelo, dados);
  const quantidade = new Map<string, number>(Object.entries(anteriores));
  for (const [campo, total] of Object.entries(preparado.fragmentos)) quantidade.set(campo, Math.max(total, quantidade.get(campo) ?? 0));
  if (contexto.transacao && contexto.escritas) {
    contexto.escritas.set(chaveEscrita(modelo, docId), { tipo: "set", dados: preparado.armazenado });
    for (const [campo, total] of quantidade) {
      const novasPartes = preparado.partes.get(campo) ?? [];
      for (let indice = 0; indice < total; indice++) {
        const chave = chaveFragmento(modelo, docId, campo, indice);
        contexto.escritas.set(chave, indice < novasPartes.length ? { tipo: "set", dados: { valor: novasPartes[indice] } } : { tipo: "delete" });
      }
    }
    return;
  }
  const lote = appFirestore().batch();
  const referencia = ref(modelo, docId);
  if (criar) lote.create(referencia, preparado.armazenado);
  else lote.set(referencia, preparado.armazenado);
  for (const [campo, total] of quantidade) {
    const novasPartes = preparado.partes.get(campo) ?? [];
    for (let indice = 0; indice < total; indice++) {
      const fragmento = appFirestore().doc(chaveFragmento(modelo, docId, campo, indice));
      if (indice < novasPartes.length) lote.set(fragmento, { valor: novasPartes[indice] });
      else lote.delete(fragmento);
    }
  }
  await lote.commit();
}

/** Sincroniza as skills dos arquivos em um lote, preservando as editadas fora da pasta. */
export async function sincronizarSkillsDoProjeto(skills: Pick<Skill, "slug" | "nome" | "descricao" | "conteudo" | "referencias" | "fonte">[]): Promise<number> {
  if (!skills.length) return 0;

  const firestore = appFirestore();
  const colecao = firestore.collection(COLECOES.skill);
  const snapshot = await colecao.get();
  const existentes = new Map(snapshot.docs.map((documento) => [String(documento.get("slug") ?? ""), documento] as const));
  const lote = firestore.batch();
  let total = 0;

  for (const skill of skills) {
    const existente = existentes.get(skill.slug);
    const anterior = existente ? paraData(existente.data() ?? {}) as DocumentData : {};
    if (existente && anterior.origem !== "pasta") continue;

    const id = existente?.id ?? docIdDaIdentidade("skill", { slug: skill.slug });
    if (!id) continue;
    const agora = new Date();
    const dados = valoresPadrao("skill", {
      ...anterior,
      ...skill,
      ativa: typeof anterior.ativa === "boolean" ? anterior.ativa : true,
      origem: "pasta",
      criadoEm: anterior.criadoEm ?? agora,
      atualizadoEm: agora,
    }, id);
    const preparado = prepararDocumento("skill", dados);
    lote.set(ref("skill", id), preparado.armazenado);

    const anteriores = anterior.__fragmentos && isObjeto(anterior.__fragmentos)
      ? anterior.__fragmentos as Record<string, number>
      : {};
    const quantidade = new Map<string, number>(Object.entries(anteriores));
    for (const [campo, partes] of preparado.partes) {
      quantidade.set(campo, Math.max(partes.length, quantidade.get(campo) ?? 0));
    }
    for (const [campo, totalPartes] of quantidade) {
      const novasPartes = preparado.partes.get(campo) ?? [];
      for (let indice = 0; indice < totalPartes; indice++) {
        const fragmento = firestore.doc(chaveFragmento("skill", id, campo, indice));
        if (indice < novasPartes.length) lote.set(fragmento, { valor: novasPartes[indice] });
        else lote.delete(fragmento);
      }
    }

    total++;
  }

  if (total) await lote.commit();
  return total;
}

async function hidratarRegistro(modelo: NomeModeloFirestore, registro: Registro, contexto: Contexto): Promise<Registro> {
  const metadados = registro.dados.__fragmentos;
  if (!isObjeto(metadados)) return registro;
  const dados = { ...registro.dados };
  delete dados.__fragmentos;
  const fragmentos: Record<string, number> = {};
  for (const [campo, totalBruto] of Object.entries(metadados)) {
    const total = Number(totalBruto);
    if (!Number.isInteger(total) || total < 1) continue;
    fragmentos[campo] = total;
    const partes = await Promise.all(Array.from({ length: total }, async (_, indice) => {
      const caminho = chaveFragmento(modelo, registro.docId, campo, indice);
      const escrita = contexto.escritas?.get(caminho);
      if (escrita?.tipo === "delete") throw new Error(`Fragmento ausente para ${modelo}.${campo}.`);
      if (escrita?.dados) return String(escrita.dados.valor ?? "");
      const referencia = appFirestore().doc(caminho);
      const snapshot = contexto.transacao ? await contexto.transacao.get(referencia) : await referencia.get();
      if (!snapshot.exists) throw new Error(`Fragmento ausente para ${modelo}.${campo}.`);
      return String(snapshot.get("valor") ?? "");
    }));
    dados[campo] = partes.join("");
  }
  return { ...registro, dados, fragmentos };
}

function valoresPadrao(modelo: NomeModeloFirestore, dados: Record<string, unknown>, id: string) {
  const agora = new Date();
  const padroes: Partial<Record<NomeModeloFirestore, Record<string, unknown>>> = {
    usuario: { versaoSessao: 1, criadoEm: agora },
    tokenSenha: { usadoEm: null },
    config: { atualizadoEm: agora },
    negocio: { whatsapp: null, telefone: null, cidade: null, categoria: null, endereco: null, site: null, instagram: null, nota: null, avaliacoes: null, linkMaps: null, placeId: null, foto: null, origem: "manual", etapa: "ENCONTRADO", etapaEm: null, valorFechado: null, motivoDescarte: null, observacoes: null, whatsappJid: null, semWhatsapp: false, respostaAutomatica: false, conversaPausada: false, prospeccaoAviso: null, prospeccaoRetomarEm: null, prospeccaoEmAndamento: false, prospeccaoEmAndamentoEm: null, prospeccaoIniciadaEm: null, contatadoEm: null, criadoEm: agora, atualizadoEm: agora },
    evento: { externoId: null, porAgente: false, automatica: false, agenteNome: null, midia: null, midiaArquivo: null, transcricao: null, porIa: false, tokens: null, lidaEm: null, criadoEm: agora },
    modelo: { trocas: "[]", exemplo: "{}", ativo: true, criadoEm: agora, atualizadoEm: agora },
    previa: { valores: "{}", status: "RASCUNHO", visitas: 0, vistaEm: null, criadoEm: agora },
    itemListaNegra: { tipo: "PALAVRA", substituicao: null, motivo: null, ativo: true, criadoEm: agora },
    skill: { referencias: "[]", ativa: true, origem: "painel", fonte: null, criadoEm: agora, atualizadoEm: agora },
    chaveApi: { ativa: true, ultimoUsoEm: null, chamadas: 0, criadoEm: agora },
    cobranca: { descricao: null, email: null, nomeCliente: null, status: "ABERTA", externoId: null, urlPagamento: null, pixCopiaCola: null, negocioId: null, agenteNome: null, criadoEm: agora, pagaEm: null },
    conversaAvulsa: { telefone: null, nome: null, naoLidas: 0, ultimaEm: agora, criadoEm: agora },
    mensagemAvulsa: { externoId: null, deMim: false, midia: null, midiaArquivo: null, transcricao: null, automatica: false, criadoEm: agora },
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
    if (campo === "tipo_termo" && isObjeto(valor)) {
      Object.assign(resultado, valor);
    } else if (campo === "OR" && Array.isArray(valor)) {
      resultado.OR = valor.map((parte) => normalizarWhere(parte as Record<string, unknown>));
    } else {
      resultado[campo] = valor;
    }
  }
  return resultado;
}

const OPERADORES: Record<string, string> = { equals: "==", in: "in", notIn: "not-in", not: "!=", lt: "<", lte: "<=", gt: ">", gte: ">=" };

function adicionarCondicoes(queryInicial: Query, whereOriginal: Record<string, unknown>): Query | null {
  const where = normalizarWhere(whereOriginal);
  let query = queryInicial;
  let temLista = false;
  for (const [campo, filtro] of Object.entries(where)) {
    if (["OR", "AND", "NOT"].includes(campo)) continue;
    if (isObjeto(filtro)) {
      if ("contains" in filtro) return null;
      if ("startsWith" in filtro) {
        const inicio = String(filtro.startsWith);
        query = query.where(campo, ">=", inicio).where(campo, "<=", `${inicio}\uf8ff`);
        continue;
      }
      for (const [operador, valor] of Object.entries(filtro)) {
        const op = OPERADORES[operador];
        if (!op) return null;
        if (op === "in" || op === "not-in" || op === "array-contains-any") {
          if (!Array.isArray(valor) || !valor.length) return null;
          const limite = op === "not-in" ? 10 : 30;
          if (valor.length > limite || temLista) return null;
          temLista = true;
        }
        query = query.where(campo, op as never, valor as never);
      }
    } else {
      query = query.where(campo, "==", filtro);
    }
  }
  return query;
}

type OpcoesLeitura = Pick<ConsultaFirestore, "distinct" | "orderBy" | "skip" | "take">;

function whereSimples(where: Record<string, unknown>) {
  return !Object.keys(normalizarWhere(where)).some((campo) => ["OR", "AND", "NOT"].includes(campo));
}

function aplicarOrdem(query: Query, ordem?: ConsultaFirestore["orderBy"]): Query | null {
  const criterios = Array.isArray(ordem) ? ordem : ordem ? [ordem] : [];
  for (const criterio of criterios) {
    for (const [campo, direcao] of Object.entries(criterio)) {
      if (direcao !== "asc" && direcao !== "desc") return null;
      query = query.orderBy(campo, direcao);
    }
  }
  return query;
}

async function lerQuery(
  modelo: NomeModeloFirestore,
  where: Record<string, unknown>,
  contexto: Contexto,
  opcoes?: OpcoesLeitura,
): Promise<Registro[] | null> {
  const filtros = normalizarWhere(where);
  const or = filtros.OR;
  const base = Object.fromEntries(Object.entries(filtros).filter(([campo]) => campo !== "OR"));
  const collection = appFirestore().collection(COLECOES[modelo]);
  const executar = async (w: Record<string, unknown>) => {
    let query = adicionarCondicoes(collection, w);
    if (!query) return null;
    const podeLimitar = !!opcoes
      && Number.isInteger(opcoes.take)
      && (opcoes.take ?? 0) >= 0
      && !opcoes.distinct?.length
      && !or
      && whereSimples(where)
      && !contexto.transacao
      && !contexto.escritas;
    if (podeLimitar) {
      const ordenada = aplicarOrdem(query, opcoes.orderBy);
      if (!ordenada) return null;
      query = ordenada;
      const quantidade = (opcoes.take ?? 0) + Math.max(0, opcoes.skip ?? 0);
      query = query.limit(quantidade);
    }
    const snapshot = contexto.transacao ? await contexto.transacao.get(query) : await query.get();
    return snapshot.docs.map((doc) => ({ docId: doc.id, dados: paraData(doc.data()) as DocumentData }));
  };

  if (Array.isArray(or)) {
    const partes: Registro[] = [];
    for (const ramo of or) {
      const resultado = await executar({ ...base, ...(ramo as Record<string, unknown>) });
      if (!resultado) return null;
      partes.push(...resultado);
    }
    const unicos = new Map(partes.map((linha) => [linha.docId, linha]));
    return [...unicos.values()];
  }
  return executar(filtros);
}

function obterEmEscritas(modelo: NomeModeloFirestore, contexto: Contexto) {
  const prefixo = `${COLECOES[modelo]}/`;
  return [...(contexto.escritas?.entries() ?? [])]
    .filter(([chave]) => chave.startsWith(prefixo) && !chave.slice(prefixo.length).includes("/"))
    .map(([chave, escrita]) => ({ docId: chave.slice(prefixo.length), escrita }));
}

async function lerRegistros(
  modelo: NomeModeloFirestore,
  where: Record<string, unknown> = {},
  contexto: Contexto = {},
  opcoes?: OpcoesLeitura,
): Promise<Registro[]> {
  let registros: Registro[];
  const id = docIdDaConsulta(modelo, where);
  if (id) {
    const caminho = `${COLECOES[modelo]}/${id}`;
    const escrita = contexto.escritas?.get(caminho);
    if (escrita?.tipo === "delete") return [];
    if (escrita?.dados) registros = [{ docId: id, dados: escrita.dados }];
    else {
      const refDoc = ref(modelo, id);
      const snapshot = contexto.transacao ? await contexto.transacao.get(refDoc) : await refDoc.get();
      registros = snapshot.exists ? [{ docId: snapshot.id, dados: paraData(snapshot.data()) as DocumentData }] : [];
    }
  } else {
    const consultados = await lerQuery(modelo, where, contexto, opcoes);
    if (consultados) registros = consultados;
    else {
      const collection = appFirestore().collection(COLECOES[modelo]);
      const snapshot = contexto.transacao ? await contexto.transacao.get(collection) : await collection.get();
      registros = snapshot.docs.map((doc) => ({ docId: doc.id, dados: paraData(doc.data()) as DocumentData }));
    }
  }

  const porId = new Map(registros.map((registro) => [registro.docId, registro]));
  for (const { docId, escrita } of obterEmEscritas(modelo, contexto)) {
    if (escrita.tipo === "delete") porId.delete(docId);
    else if (escrita.dados) porId.set(docId, { docId, dados: escrita.dados });
  }
  const hidratados = await Promise.all([...porId.values()].map((registro) => hidratarRegistro(modelo, registro, contexto)));
  const normalizado = normalizarWhere(where);
  return hidratados.filter((registro) => corresponde(registro.dados, normalizado));
}

function valorCampo(documento: Record<string, unknown>, caminho: string) {
  return caminho.split(".").reduce<unknown>((atual, parte) => (isObjeto(atual) ? atual[parte] : undefined), documento);
}

function comparar(a: unknown, b: unknown): number {
  const x = a instanceof Date ? a.getTime() : a instanceof Timestamp ? a.toMillis() : a;
  const y = b instanceof Date ? b.getTime() : b instanceof Timestamp ? b.toMillis() : b;
  if (x === y) return 0;
  if (x === null || x === undefined) return -1;
  if (y === null || y === undefined) return 1;
  return (x as string | number) < (y as string | number) ? -1 : 1;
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
    const atual = valorCampo(documento, campo);
    if (!isObjeto(esperado)) {
      if (atual !== esperado && comparar(atual, esperado) !== 0) return false;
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

function ordenar<T extends Record<string, unknown>>(itens: T[], ordem?: ConsultaFirestore["orderBy"]) {
  const lista = Array.isArray(ordem) ? ordem : ordem ? [ordem] : [];
  if (!lista.length) return itens;
  return [...itens].sort((a, b) => {
    for (const criterio of lista) {
      const entrada = Object.entries(criterio)[0];
      if (!entrada) continue;
      const [campo, direcao] = entrada;
      const resultado = comparar(valorCampo(a, campo), valorCampo(b, campo));
      if (resultado) return resultado * (direcao === "desc" ? -1 : 1);
    }
    return 0;
  });
}

function whereDoRegistro(modelo: NomeModeloFirestore, documento: Record<string, unknown>) {
  return modelo === "config" ? { chave: documento.chave } : { id: documento.id };
}

function projetar(documento: Record<string, unknown>, select: Record<string, unknown> | undefined, modelo: NomeModeloFirestore) {
  if (!select) return { ...documento };
  return Object.fromEntries(
    Object.entries(select)
      .filter(([campo, ativo]) => ativo === true || (campo === "_count" && isObjeto(ativo) && documento._count !== undefined) || (!!RELACOES[modelo]?.[campo] && isObjeto(ativo) && documento[campo] !== undefined))
      .map(([campo]) => [campo, documento[campo]]),
  );
}

type Relacao = { modelo: NomeModeloFirestore; chave: string; varios?: boolean };
const RELACOES: Partial<Record<NomeModeloFirestore, Record<string, Relacao>>> = {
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

function relacoesSelecionadas(modelo: NomeModeloFirestore, select?: Record<string, unknown>) {
  if (!select) return {};
  const relacoes = RELACOES[modelo] ?? {};
  return Object.fromEntries(
    Object.entries(select).filter(([nome, opcoes]) => relacoes[nome] && (opcoes === true || isObjeto(opcoes))),
  );
}

async function incluirRelacoes(modelo: NomeModeloFirestore, itens: Record<string, unknown>[], include: Record<string, unknown> | undefined, contexto: Contexto): Promise<Record<string, unknown>[]> {
  if (!include || !itens.length) return itens;
  const saida = itens.map((item) => ({ ...item }));
  const relacoes = RELACOES[modelo] ?? {};
  for (const [nome, opcoesRaw] of Object.entries(include)) {
    if (opcoesRaw === false || opcoesRaw === null || opcoesRaw === undefined) continue;
    const opcoes = opcoesRaw === true ? {} : (opcoesRaw as Record<string, unknown>);
    if (nome === "_count") {
      const selecionados = (opcoes.select as Record<string, unknown> | undefined) ?? {};
      for (let i = 0; i < saida.length; i++) {
        const contagens: Record<string, number> = {};
        for (const [nomeRelacao, ativo] of Object.entries(selecionados)) {
          if (!ativo) continue;
          const relacao = relacoes[nomeRelacao];
          if (!relacao) continue;
          const id = relacao.chave === "usuarioId" ? saida[i].id : saida[i].id;
          const filtro = isObjeto(ativo) && isObjeto(ativo.where) ? ativo.where as Record<string, unknown> : {};
          contagens[nomeRelacao] = (await lerRegistros(relacao.modelo, { ...filtro, [relacao.chave]: id }, contexto)).length;
        }
        saida[i]._count = contagens;
      }
      continue;
    }
    const relacao = relacoes[nome];
    if (!relacao) continue;
    for (let i = 0; i < saida.length; i++) {
      const filtro = isObjeto(opcoes.where) ? opcoes.where as Record<string, unknown> : {};
      const where = whereDaRelacao(relacao, saida[i], filtro);
      const leitura: OpcoesLeitura = {
        orderBy: opcoes.orderBy as ConsultaFirestore["orderBy"],
        skip: typeof opcoes.skip === "number" ? opcoes.skip : undefined,
        take: typeof opcoes.take === "number" ? opcoes.take : undefined,
      };
      const filhos = where && opcoes.take !== 0 ? await lerRegistros(relacao.modelo, where, contexto, leitura) : [];
      let documentos = filhos.map((filho) => ({ ...filho.dados }));
      documentos = ordenar(documentos, opcoes.orderBy as ConsultaFirestore["orderBy"]);
      if (typeof opcoes.skip === "number") documentos = documentos.slice(opcoes.skip);
      if (typeof opcoes.take === "number") documentos = documentos.slice(0, opcoes.take);
      const select = opcoes.select as Record<string, unknown> | undefined;
      const nestedRelations = { ...relacoesSelecionadas(relacao.modelo, select), ...(opcoes.include as Record<string, unknown> | undefined) };
      documentos = await incluirRelacoes(relacao.modelo, documentos, nestedRelations, contexto);
      documentos = documentos.map((documento) => projetar(documento, select, relacao.modelo));
      saida[i][nome] = relacao.varios ? documentos : documentos[0] ?? null;
    }
  }
  return saida;
}

async function buscar(modelo: NomeModeloFirestore, args: ConsultaFirestore = {}, contexto: Contexto = {}): Promise<Record<string, unknown>[]> {
  if (args.take === 0) return [];
  let documentos = (await lerRegistros(modelo, args.where as Record<string, unknown> | undefined, contexto, args)).map((linha) => ({ ...linha.dados }));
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
  if (args.skip) documentos = documentos.slice(args.skip);
  if (typeof args.take === "number") documentos = documentos.slice(0, args.take);
  const select = args.select as Record<string, unknown> | undefined;
  const relacoesIncluidas = { ...relacoesSelecionadas(modelo, select), ...(args.include as Record<string, unknown> | undefined) };
  const contagensSelecionadas = (args.select as Record<string, unknown> | undefined)?._count;
  if (contagensSelecionadas && !relacoesIncluidas._count) relacoesIncluidas._count = contagensSelecionadas;
  const incluidos = await incluirRelacoes(modelo, documentos, relacoesIncluidas, contexto);
  return incluidos.map((documento) => projetar(documento, select, modelo));
}

function atualizarDados(modelo: NomeModeloFirestore, atuais: DocumentData, mudancas: Record<string, unknown>) {
  const novo = { ...atuais };
  const patch: Record<string, unknown> = {};
  for (const [campo, valor] of Object.entries(mudancas)) {
    if (valor === undefined) continue;
    if (isObjeto(valor) && "increment" in valor) {
      const aumento = Number(valor.increment);
      novo[campo] = Number(atuais[campo] ?? 0) + aumento;
      patch[campo] = FieldValue.increment(aumento);
    } else if (isObjeto(valor) && "decrement" in valor) {
      const queda = Number(valor.decrement);
      novo[campo] = Number(atuais[campo] ?? 0) - queda;
      patch[campo] = FieldValue.increment(-queda);
    } else if (isObjeto(valor) && "set" in valor) {
      novo[campo] = valor.set;
      patch[campo] = valor.set;
    } else {
      novo[campo] = valor;
      patch[campo] = valor;
    }
  }
  if ("atualizadoEm" in atuais && mudancas.atualizadoEm === undefined) {
    novo.atualizadoEm = new Date();
    patch.atualizadoEm = novo.atualizadoEm;
  }
  return { novo: paraFirestore(novo) as DocumentData, patch: patch as DocumentData };
}

function chaveEscrita(modelo: NomeModeloFirestore, id: string) {
  return `${COLECOES[modelo]}/${id}`;
}

async function confirmarEscritas(contexto: Contexto) {
  if (!contexto.transacao || !contexto.escritas) return;
  for (const [caminho, escrita] of contexto.escritas) {
    const referencia = appFirestore().doc(caminho);
    if (escrita.tipo === "delete") contexto.transacao.delete(referencia);
    else contexto.transacao.set(referencia, escrita.dados ?? {});
  }
}

function construirCliente(contexto: Contexto = {}): ClienteFirestore {
  const cliente = {} as ClienteFirestore;
  for (const modelo of Object.keys(COLECOES) as NomeModeloFirestore[]) {
    const delegado = {} as Record<string, any>;
    delegado.findMany = ((args = {}) => buscar(modelo, args, contexto)) as never;
    delegado.findFirst = (async (args = {}) => ((await buscar(modelo, { ...args, take: 1 }, contexto))[0] ?? null)) as never;
    delegado.findUnique = (async (args: ConsultaFirestore & { where: Record<string, unknown> }) => {
      const linhas = await lerRegistros(modelo, args.where, contexto);
      if (!linhas.length) return null;
      const resultado = await buscar(modelo, { ...args, where: whereDoRegistro(modelo, linhas[0].dados) }, contexto);
      return resultado[0] ?? null;
    }) as never;
    delegado.findUniqueOrThrow = (async (args: ConsultaFirestore & { where: Record<string, unknown> }) => {
      const registro = await delegado.findUnique(args);
      if (!registro) throw new Error(`${modelo} não encontrado.`);
      return registro;
    }) as never;
    delegado.create = (async ({ data, select, include }: { data: Record<string, unknown>; select?: Record<string, unknown>; include?: Record<string, unknown> }) => {
      const dados = data as Record<string, unknown>;
      const id = String(dados.id ?? docIdDaIdentidade(modelo, dados) ?? appFirestore().collection(COLECOES[modelo]).doc().id);
      const valor = valoresPadrao(modelo, dados, id);
      const criar = async (ctx: Contexto) => {
        const existente = ctx.transacao ? await ctx.transacao.get(ref(modelo, id)) : await ref(modelo, id).get();
        const caminho = chaveEscrita(modelo, id);
        if (existente.exists || ctx.escritas?.has(caminho)) throw new Error("Já existe um registro de " + modelo + " com este identificador.");
        for (const campo of CAMPOS_UNICOS[modelo] ?? []) {
          if (campo !== "tipo_termo" && (valor[campo] === undefined || valor[campo] === null)) continue;
          const existentes = await lerRegistros(modelo, campo === "tipo_termo" ? { tipo_termo: { tipo: valor.tipo, termo: valor.termo } } : { [campo]: valor[campo] }, ctx);
          if (existentes.length) throw new Error(`Já existe um registro de ${modelo} com ${campo} igual.`);
        }
        await persistirDocumento(modelo, id, valor as DocumentData, {}, ctx, true);
        const saida = (await buscar(modelo, { where: whereDoRegistro(modelo, valor), select, include }, ctx))[0];
        return saida;
      };
      if (contexto.transacao) return criar(contexto);
      return appFirestore().runTransaction(async (transacao) => {
        const ctx: Contexto = { transacao, escritas: new Map() };
        const resultado = await criar(ctx);
        await confirmarEscritas(ctx);
        return resultado;
      });
    }) as never;
    delegado.update = (async ({ where, data, select, include }: { where: Record<string, unknown>; data: Record<string, unknown>; select?: Record<string, unknown>; include?: Record<string, unknown> }) => {
      const registros = await lerRegistros(modelo, where, contexto);
      const registro = registros[0];
      if (!registro) throw new Error(`${modelo} não encontrado.`);
      for (const campo of CAMPOS_UNICOS[modelo] ?? []) {
        if (data[campo] === undefined || data[campo] === registro.dados[campo] || data[campo] === null) continue;
        const existentes = await lerRegistros(modelo, { [campo]: data[campo] }, contexto);
        if (existentes.some((linha) => linha.docId !== registro.docId)) throw new Error(`Já existe um registro de ${modelo} com ${campo} igual.`);
      }
      const atualizado = atualizarDados(modelo, registro.dados, data);
      const camposGrandes = CAMPOS_FRAGMENTADOS[modelo] ?? [];
      const alterouCampoGrande = camposGrandes.some((campo) => data[campo] !== undefined);
      if (contexto.transacao) await persistirDocumento(modelo, registro.docId, atualizado.novo, registro.fragmentos, contexto);
      else if (alterouCampoGrande) await persistirDocumento(modelo, registro.docId, atualizado.novo, registro.fragmentos);
      else await ref(modelo, registro.docId).update(atualizado.patch);
      return (await buscar(modelo, { where: whereDoRegistro(modelo, registro.dados), select, include }, contexto))[0];
    }) as never;
    delegado.updateMany = async ({ where = {}, data }: { where?: Record<string, unknown>; data: Record<string, unknown> }) => {
      const registros = await lerRegistros(modelo, where, contexto);
      if (contexto.transacao && contexto.escritas) {
        for (const registro of registros) await persistirDocumento(modelo, registro.docId, atualizarDados(modelo, registro.dados, data).novo, registro.fragmentos, contexto);
      } else if ((CAMPOS_FRAGMENTADOS[modelo] ?? []).some((campo) => data[campo] !== undefined)) {
        for (const registro of registros) await persistirDocumento(modelo, registro.docId, atualizarDados(modelo, registro.dados, data).novo, registro.fragmentos);
      } else {
        for (let inicio = 0; inicio < registros.length; inicio += 450) {
          const lote = appFirestore().batch();
          for (const registro of registros.slice(inicio, inicio + 450)) lote.update(ref(modelo, registro.docId), atualizarDados(modelo, registro.dados, data).patch);
          if (registros.length) await lote.commit();
        }
      }
      return { count: registros.length };
    };
    delegado.upsert = async ({ where, create, update, select, include }: { where: Record<string, unknown>; create: Record<string, unknown>; update: Record<string, unknown>; select?: Record<string, unknown>; include?: Record<string, unknown> }) => {
      const executar = async (ctx: Contexto) => {
        const clienteContextual = construirCliente(ctx);
        const registro = (await lerRegistros(modelo, where, ctx))[0];
        if (registro) return (clienteContextual[modelo] as any).update({ where: whereDoRegistro(modelo, registro.dados), data: update, select, include });
        return (clienteContextual[modelo] as any).create({ data: create, select, include });
      };
      if (contexto.transacao) return executar(contexto) as Promise<ModelosFirestore[typeof modelo]>;
      return appFirestore().runTransaction(async (transacao) => {
        const ctx: Contexto = { transacao, escritas: new Map() };
        const resultado = await executar(ctx);
        await confirmarEscritas(ctx);
        return resultado;
      }) as Promise<ModelosFirestore[typeof modelo]>;
    };
    delegado.delete = async ({ where }: { where: Record<string, unknown> }) => {
      const registro = (await lerRegistros(modelo, where, contexto))[0];
      if (!registro) throw new Error(`${modelo} não encontrado.`);
      const resultado = { ...registro.dados } as unknown as ModelosFirestore[typeof modelo];
      const executar = async (ctx: Contexto) => {
        if (modelo === "usuario") await cliente.tokenSenha.deleteMany({ where: { usuarioId: registro.dados.id } });
        if (modelo === "negocio") {
          await cliente.evento.deleteMany({ where: { negocioId: registro.dados.id } });
          await cliente.previa.deleteMany({ where: { negocioId: registro.dados.id } });
          await cliente.cobranca.updateMany({ where: { negocioId: registro.dados.id }, data: { negocioId: null } });
        }
        if (modelo === "modelo") await cliente.previa.deleteMany({ where: { modeloId: registro.dados.id } });
        if (modelo === "conversaAvulsa") await cliente.mensagemAvulsa.deleteMany({ where: { conversaId: registro.dados.id } });
        for (const [campo, total] of Object.entries(registro.fragmentos ?? {})) {
          for (let indice = 0; indice < total; indice++) {
            const caminho = chaveFragmento(modelo, registro.docId, campo, indice);
            if (ctx.transacao && ctx.escritas) ctx.escritas.set(caminho, { tipo: "delete" });
            else await appFirestore().doc(caminho).delete();
          }
        }
        if (ctx.transacao && ctx.escritas) ctx.escritas.set(chaveEscrita(modelo, registro.docId), { tipo: "delete" });
        else await ref(modelo, registro.docId).delete();
      };
      if (contexto.transacao) await executar(contexto);
      else await appFirestore().runTransaction(async (transacao) => {
        const ctx: Contexto = { transacao, escritas: new Map() };
        await executar(ctx);
        await confirmarEscritas(ctx);
      });
      return resultado;
    };
    delegado.deleteMany = async ({ where = {} }: { where?: Record<string, unknown> }) => {
      const registros = await lerRegistros(modelo, where, contexto);
      if (contexto.transacao && contexto.escritas) {
        for (const registro of registros) {
          for (const [campo, total] of Object.entries(registro.fragmentos ?? {})) {
            for (let indice = 0; indice < total; indice++) {
              contexto.escritas.set(chaveFragmento(modelo, registro.docId, campo, indice), { tipo: "delete" });
            }
          }
          contexto.escritas.set(chaveEscrita(modelo, registro.docId), { tipo: "delete" });
        }
      } else {
        const caminhos = registros.flatMap((registro) => [
          ...Object.entries(registro.fragmentos ?? {}).flatMap(([campo, total]) =>
            Array.from({ length: total }, (_, indice) => chaveFragmento(modelo, registro.docId, campo, indice)),
          ),
          chaveEscrita(modelo, registro.docId),
        ]);
        for (let inicio = 0; inicio < caminhos.length; inicio += 450) {
          const lote = appFirestore().batch();
          for (const caminho of caminhos.slice(inicio, inicio + 450)) lote.delete(appFirestore().doc(caminho));
          await lote.commit();
        }
      }
      return { count: registros.length };
    };
    delegado.count = async (args: { where?: Record<string, unknown> } = {}) => contarRegistros(modelo, args.where, contexto);
    delegado.aggregate = async (args: Record<string, any>) => agregarRegistros(modelo, args, contexto);
    delegado.groupBy = async (args: Record<string, any>) => agrupar(await lerRegistros(modelo, args.where, contexto).then((linhas) => linhas.map((linha) => linha.dados)), args) as never;
    cliente[modelo] = delegado as never;
  }
  return cliente;
}

function agregar(dados: DocumentData[], args: Record<string, unknown>) {
  const resultado: Record<string, unknown> = {};
  for (const operador of ["_sum", "_avg", "_min", "_max"] as const) {
    const campos = args[operador] as Record<string, boolean> | undefined;
    if (!campos) continue;
    const valores: Record<string, unknown> = {};
    for (const campo of Object.keys(campos)) {
      const numeros = dados.map((item) => item[campo]).filter((valor) => valor !== null && valor !== undefined) as (number | Date)[];
      if (!numeros.length) valores[campo] = null;
      else if (operador === "_sum") valores[campo] = numeros.reduce<number>((soma, valor) => soma + Number(valor), 0);
      else if (operador === "_avg") valores[campo] = numeros.reduce<number>((soma, valor) => soma + Number(valor), 0) / numeros.length;
      else valores[campo] = numeros.reduce((extremo, valor) => (operador === "_min" ? (comparar(valor, extremo) < 0 ? valor : extremo) : comparar(valor, extremo) > 0 ? valor : extremo));
    }
    resultado[operador] = valores;
  }
  if (args._count) resultado._count = { _all: dados.length };
  return resultado;
}

function consultaAgregavel(modelo: NomeModeloFirestore, where: Record<string, unknown> = {}, contexto: Contexto = {}) {
  if (contexto.transacao || contexto.escritas || !whereSimples(where)) return null;
  return adicionarCondicoes(appFirestore().collection(COLECOES[modelo]), where);
}

async function contarRegistros(modelo: NomeModeloFirestore, where: Record<string, unknown> = {}, contexto: Contexto = {}) {
  if (docIdDaConsulta(modelo, where)) return (await lerRegistros(modelo, where, contexto)).length;
  const query = consultaAgregavel(modelo, where, contexto);
  if (!query) return (await lerRegistros(modelo, where, contexto)).length;
  const snapshot = await query.count().get();
  return snapshot.data().count;
}

async function agregarRegistros(modelo: NomeModeloFirestore, args: Record<string, any>, contexto: Contexto = {}) {
  const where = args.where as Record<string, unknown> | undefined;
  const query = consultaAgregavel(modelo, where, contexto);
  if (!query || args._min || args._max) {
    return agregar(await lerRegistros(modelo, where, contexto).then((linhas) => linhas.map((linha) => linha.dados)), args);
  }

  const campos: Record<string, ReturnType<typeof AggregateField.count> | ReturnType<typeof AggregateField.sum> | ReturnType<typeof AggregateField.average>> = {};
  const aliases: { operacao: "_sum" | "_avg" | "_count"; campo: string; alias: string }[] = [];
  let proximoAlias = 0;
  for (const operacao of ["_sum", "_avg"] as const) {
    const solicitados = args[operacao] as Record<string, boolean> | undefined;
    for (const [campo, ativo] of Object.entries(solicitados ?? {})) {
      if (!ativo) continue;
      const alias = `agregado_${proximoAlias++}`;
      campos[alias] = operacao === "_sum" ? AggregateField.sum(campo) : AggregateField.average(campo);
      aliases.push({ operacao, campo, alias });
    }
  }
  if (args._count?._all) {
    const alias = `agregado_${proximoAlias++}`;
    campos[alias] = AggregateField.count();
    aliases.push({ operacao: "_count", campo: "_all", alias });
  }
  if (!aliases.length) {
    return agregar(await lerRegistros(modelo, where, contexto).then((linhas) => linhas.map((linha) => linha.dados)), args);
  }

  const snapshot = await query.aggregate(campos).get();
  const dados = snapshot.data() as Record<string, number | null>;
  const resultado: Record<string, Record<string, number | null>> = {};
  for (const { operacao, campo, alias } of aliases) {
    resultado[operacao] ??= {};
    resultado[operacao][campo] = dados[alias] ?? null;
  }
  return resultado;
}

function agrupar(dados: DocumentData[], args: Record<string, unknown>) {
  const campos = args.by as string[];
  const grupos = new Map<string, DocumentData[]>();
  for (const documento of dados) {
    const chave = JSON.stringify(campos.map((campo) => documento[campo]));
    const grupo = grupos.get(chave) ?? [];
    grupo.push(documento);
    grupos.set(chave, grupo);
  }
  let resultado = [...grupos.values()].map((grupo) => ({ ...Object.fromEntries(campos.map((campo) => [campo, grupo[0][campo]])), ...agregar(grupo, args) }));
  const ordem = args.orderBy as Record<string, unknown> | Record<string, unknown>[] | undefined;
  if (ordem) {
    const criterios = Array.isArray(ordem) ? ordem : [ordem];
    resultado = resultado.sort((a, b) => {
      for (const criterio of criterios) {
        const alvo = Object.entries(criterio)[0];
        if (!alvo) continue;
        const [campo, direcao] = alvo;
        const valorOrdem = isObjeto(direcao) ? Object.entries(direcao)[0] : null;
        const valorA = valorOrdem ? valorCampo(a, `${campo}.${valorOrdem[0]}`) : a[campo];
        const valorB = valorOrdem ? valorCampo(b, `${campo}.${valorOrdem[0]}`) : b[campo];
        const resultadoComparacao = comparar(valorA, valorB) * ((valorOrdem?.[1] ?? direcao) === "desc" ? -1 : 1);
        if (resultadoComparacao) return resultadoComparacao;
      }
      return 0;
    });
  }
  if (typeof args.take === "number") resultado = resultado.slice(0, args.take);
  return resultado;
}

const base = construirCliente();

export const db: ClienteDeDados = Object.assign(base, {
  $transaction<T>(trabalho: (tx: ClienteFirestore) => Promise<T>): Promise<T> {
    return appFirestore().runTransaction(async (transacao) => {
      const contexto: Contexto = { transacao, escritas: new Map() };
      const resultado = await trabalho(construirCliente(contexto));
      await confirmarEscritas(contexto);
      return resultado;
    });
  },
});

export const nomeDoBanco = "Cloud Firestore";
