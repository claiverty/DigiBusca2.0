import { readFileSync } from "node:fs";
import { isIP } from "node:net";

import { cifrar, decifrar } from "@/backend/config/crypto";
import { GRUPOS, provedor, type GrupoId } from "@/backend/domain/connections";
import { db } from "@/backend/data/database";
import { ipPublico } from "@/backend/http/safeMedia";

/**
 * Configurações guardadas nos registros do Supabase PostgreSQL.
 *   integracao.{grupo}.{provedor} → { campo: valor } (secretos cifrados)
 *   ativo.{grupo}                 → "id do provedor ativo"
 *   conversa                      → travas do envio
 *   geral                         → nome do sistema e endereço público
 */

export type Valores = Record<string, string | boolean | string[]>;

async function lerBruto(chave: string): Promise<string | null> {
  return (await db.config.findUnique({ where: { chave } }))?.valor ?? null;
}

async function gravar(chave: string, valor: string) {
  await db.config.upsert({ where: { chave }, update: { valor }, create: { chave, valor } });
}

async function lerJson<T>(chave: string, padrao: T): Promise<T> {
  const v = await lerBruto(chave);
  if (!v) return padrao;
  try {
    return { ...padrao, ...JSON.parse(v) };
  } catch {
    return padrao;
  }
}

// ---------------------------------------------------------------- integrações

/**
 * Busca e WhatsApp (Baileys) vêm pré-ligados pelo .env que o `npm run setup`
 * escreve: assim funcionam na primeira vez, sem colar token nenhum.
 */
function doAmbiente(g: GrupoId, p: string): Valores | null {
  if (g === "busca" && p === "busca" && process.env.BUSCA_TOKEN) return { url: process.env.BUSCA_URL || "http://127.0.0.1:4310", token: process.env.BUSCA_TOKEN };
  if (g === "whatsapp" && p === "baileys" && process.env.WHATSAPP_TOKEN) return { url: process.env.WHATSAPP_URL || "http://127.0.0.1:4320", token: process.env.WHATSAPP_TOKEN };
  if (g === "whatsapp" && p === "evolution") {
    const apiKey = process.env.EVOLUTION_API_KEY?.trim() || "";
    const instancia = process.env.EVOLUTION_INSTANCE?.trim() || "";
    if (apiKey && instancia) return { url: process.env.EVOLUTION_URL || "http://evolution-api:8080", apiKey, instancia };
  }
  if (g === "ia" && p === "openclaw") {
    let chave = process.env.OPENCLAW_GATEWAY_TOKEN?.trim() ?? "";
    const arquivo = process.env.OPENCLAW_GATEWAY_TOKEN_FILE;
    if (arquivo) {
      try {
        chave = readFileSync(arquivo, "utf8").trim() || chave;
      } catch {
        // O provedor fica indisponível até o segredo existir no volume privado.
      }
    }
    if (chave) return { url: process.env.OPENCLAW_GATEWAY_URL || "http://openclaw-gateway:18789/v1", chave, modelo: process.env.OPENCLAW_MODEL || "openclaw/main" };
  }
  if (g === "voz" && p === "local" && process.env.VOZ_TOKEN) return { url: process.env.VOZ_URL || "http://127.0.0.1:4330", token: process.env.VOZ_TOKEN, voz: "dii", velocidade: "1.0" };
  return null;
}

/** Valores do provedor, com os secretos já decifrados (uso no servidor). */
export async function integracao(g: GrupoId, p: string): Promise<Valores | null> {
  const bruto = await lerBruto(`integracao.${g}.${p}`);
  if (!bruto) return doAmbiente(g, p);
  const v = JSON.parse(bruto) as Valores;
  const def = provedor(g, p);
  for (const c of def?.campos ?? []) {
    if (c.secreto && typeof v[c.id] === "string" && v[c.id]) v[c.id] = (await decifrar(v[c.id] as string)) ?? "";
  }
  return v;
}

/** Provedor ativo e os valores dele; null quando nada está ligado. */
export async function ativo(g: GrupoId): Promise<{ id: string; valores: Valores } | null> {
  const padrao = GRUPOS.find((x) => x.id === g)!.multiplo
    ? g === "whatsapp" && process.env.EVOLUTION_API_KEY?.trim() && process.env.EVOLUTION_INSTANCE?.trim()
      ? "evolution"
      : g === "whatsapp" && process.env.WHATSAPP_TOKEN
        ? "baileys"
        : g === "voz" && process.env.VOZ_TOKEN
          ? "local"
          : null
    : GRUPOS.find((x) => x.id === g)!.provedores[0].id;
  const id = (await lerBruto(`ativo.${g}`)) ?? padrao;
  if (!id) return null;
  const valores = await integracao(g, id);
  return valores ? { id, valores } : null;
}

export async function definirAtivo(g: GrupoId, p: string | null) {
  if (p === null) {
    await db.config.deleteMany({ where: { chave: `ativo.${g}` } });
  }
  else await gravar(`ativo.${g}`, p);
}

/**
 * Salva os campos de um provedor. Secreto vazio mantém o que já estava
 * (a tela nunca recebe o valor de volta).
 */
const PROVEDORES_INTERNOS = new Set(["busca", "baileys", "local", "openclaw"]);

function validarUrlIntegracao(valor: string, permitirInterno: boolean) {
  let u: URL;
  try {
    u = new URL(valor);
  } catch {
    throw new Error("URL de integração inválida.");
  }
  if ((u.protocol !== "http:" && u.protocol !== "https:") || u.username || u.password) {
    throw new Error("URL de integração precisa usar HTTP/HTTPS sem credenciais embutidas.");
  }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "metadata.google.internal" || host === "169.254.169.254" || host.startsWith("169.254.") || host === "fd00:ec2::254") {
    throw new Error("Endereço reservado não permitido.");
  }
  if (!permitirInterno) {
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || (isIP(host) !== 0 && !ipPublico(host))) {
      throw new Error("Provedor externo não aceita endereço local ou privado.");
    }
  }
}

export async function salvarIntegracao(g: GrupoId, p: string, entrada: Valores) {
  const def = provedor(g, p);
  if (!def) throw new Error("Provedor desconhecido");
  const atual = (await integracao(g, p)) ?? {};
  const saida: Valores = {};
  const permitirInterno = PROVEDORES_INTERNOS.has(p);
  for (const c of def.campos) {
    let v = entrada[c.id];
    if (c.tipo === "booleano") v = v === true || v === "true" || v === "on";
    else if (typeof v === "string") v = v.trim();
    if ((c.id === "url" || c.id === "baseUrl") && typeof v === "string" && v) {
      validarUrlIntegracao(v, permitirInterno);
    }
    if (c.secreto) {
      const valor = typeof v === "string" && v ? v : (atual[c.id] as string | undefined) ?? "";
      saida[c.id] = valor ? await cifrar(valor) : "";
    } else saida[c.id] = v ?? "";
  }
  await gravar(`integracao.${g}.${p}`, JSON.stringify(saida));
}

export async function apagarIntegracao(g: GrupoId, p: string) {
  await db.config.deleteMany({ where: { chave: `integracao.${g}.${p}` } });
  if ((await lerBruto(`ativo.${g}`)) === p) await definirAtivo(g, null);
}

export type ResumoCampo = { id: string; preenchido: boolean; mostra: string };

/** O que a tela pode ver: valores comuns inteiros, secretos só os 4 últimos. */
export async function resumoIntegracoes() {
  const linhas = await db.config.findMany({ where: { chave: { startsWith: "integracao." } } });
  const ativos = await db.config.findMany({ where: { chave: { startsWith: "ativo." } } });
  const r: Record<string, { ativo: string | null; provedores: Record<string, Record<string, ResumoCampo>> }> = {};
  for (const g of GRUPOS) {
    r[g.id] = { ativo: ativos.find((a) => a.chave === `ativo.${g.id}`)?.valor ?? null, provedores: {} };
    const chaveAtual = `integracao.${g.id}.${g.provedores[0].id}`;
    if (!g.multiplo && linhas.some((l) => l.chave === chaveAtual)) r[g.id].ativo = g.provedores[0].id;
  }
  for (const [g, p] of [["busca", "busca"], ["whatsapp", "evolution"], ["whatsapp", "baileys"], ["voz", "local"], ["ia", "openclaw"]] as [GrupoId, string][]) {
    const amb = doAmbiente(g, p);
    if (!amb || linhas.some((l) => l.chave === `integracao.${g}.${p}`)) continue;
    const campos: Record<string, ResumoCampo> = {};
    if (amb.url) campos.url = { id: "url", preenchido: true, mostra: String(amb.url) };
    const idChave = g === "ia" ? "chave" : p === "evolution" ? "apiKey" : "token";
    if (amb[idChave]) campos[idChave] = { id: idChave, preenchido: true, mostra: `••••${String(amb[idChave]).slice(-4)} (.env)` };
    if (amb.instancia) campos.instancia = { id: "instancia", preenchido: true, mostra: String(amb.instancia) };
    if (amb.modelo) campos.modelo = { id: "modelo", preenchido: true, mostra: String(amb.modelo) };
    if (amb.voz) campos.voz = { id: "voz", preenchido: true, mostra: String(amb.voz) };
    if (amb.velocidade) campos.velocidade = { id: "velocidade", preenchido: true, mostra: String(amb.velocidade) };
    r[g].provedores[p] = campos;
    if (g !== "ia" && !r[g].ativo) r[g].ativo = p;
  }
  for (const l of linhas) {
    const [, g, p] = l.chave.split(".") as [string, GrupoId, string];
    const def = provedor(g, p);
    if (!def || !r[g]) continue;
    const v = JSON.parse(l.valor) as Valores;
    const campos: Record<string, ResumoCampo> = {};
    for (const c of def.campos) {
      const bruto = v[c.id];
      if (c.secreto) {
        const claro = typeof bruto === "string" && bruto ? ((await decifrar(bruto)) ?? "") : "";
        campos[c.id] = { id: c.id, preenchido: !!claro, mostra: claro ? `••••${claro.slice(-4)}` : "" };
      } else {
        const valor = typeof bruto === "boolean" ? String(bruto) : Array.isArray(bruto) ? bruto.join(", ") : (bruto ?? "");
        const mostra = g === "email" && c.id === "remetente" && valor ? valor.match(/<([^<>]+)>/)?.[1]?.trim() || valor : valor;
        campos[c.id] = { id: c.id, preenchido: bruto !== "" && bruto !== undefined && bruto !== false, mostra };
      }
    }
    r[g].provedores[p] = campos;
  }
  return r;
}

// ---------------------------------------------------------------- conversa

export type ConfigConversa = {
  pausado: boolean;
  somenteTeste: boolean;
  numerosTeste: string[];
  limiteDia: number;
  intervaloMinSeg: number;
  intervaloMaxSeg: number;
  proximoEnvioEm: string | null;
};

export const CONVERSA_PADRAO: ConfigConversa = {
  pausado: true,
  somenteTeste: true,
  numerosTeste: [],
  limiteDia: 20,
  intervaloMinSeg: 180,
  intervaloMaxSeg: 480,
  proximoEnvioEm: null,
};

export const configConversa = () => lerJson("conversa", CONVERSA_PADRAO);
export async function salvarConversa(c: Partial<ConfigConversa>) {
  await gravar("conversa", JSON.stringify({ ...(await configConversa()), ...c }));
}

// ---------------------------------------------------------------- geral

export type ConfigGeral = { nomeSistema: string; appUrl: string; validadePreviaDias: number };
export const NOME_SISTEMA_PADRAO = "DigiBusca";
export const GERAL_PADRAO: ConfigGeral = { nomeSistema: NOME_SISTEMA_PADRAO, appUrl: "", validadePreviaDias: 30 };
export async function configGeral() {
  const geral = await lerJson("geral", GERAL_PADRAO);
  // Remover a marca antiga do valor padrão, mantendo nomes customizados intactos.
  return geral.nomeSistema === "DigiBusca by DigiUP" ? { ...geral, nomeSistema: NOME_SISTEMA_PADRAO } : geral;
}
export async function salvarGeral(c: Partial<ConfigGeral>) {
  await gravar("geral", JSON.stringify({ ...(await configGeral()), ...c }));
}

/** Endereço público configurado. Sem configuração, usa localhost apenas para desenvolvimento. */
export async function enderecoPublico(_req?: Request): Promise<string> {
  const salvo = process.env.APP_URL?.trim() || (await configGeral()).appUrl || "";
  if (salvo) {
    const valor = /^(https?):\/\//i.test(salvo) ? salvo : `${/^localhost(?::|$)|^127\./i.test(salvo) ? "http" : "https"}://${salvo}`;
    try {
      const url = new URL(valor);
      if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password) return url.origin;
    } catch {
      // Uma URL inválida não deve ser usada para criar links externos.
    }
  }
  return "http://localhost:3000";
}

const TTL_INSTALADO_MS = 60_000;
const TTL_INSTALADO_NEGATIVO_MS = 3_000;
const TTL_ERRO_INSTALADO_MS = 10_000;
let versaoCacheInstalado = 0;
let cacheInstalado: { valor: boolean; expiraEm: number } | null = null;
let erroCacheInstalado: { erro: unknown; expiraEm: number } | null = null;
let leituraInstalado: { versao: number; promessa: Promise<boolean> } | null = null;

export function invalidarCacheInstalado() {
  versaoCacheInstalado++;
  cacheInstalado = null;
  erroCacheInstalado = null;
  leituraInstalado = null;
}

/** A existência de usuários muda raramente; evita consultar o banco em toda visita. */
export async function instalado() {
  const agora = Date.now();
  if (cacheInstalado && cacheInstalado.expiraEm > agora) return cacheInstalado.valor;
  if (erroCacheInstalado && erroCacheInstalado.expiraEm > agora) throw erroCacheInstalado.erro;
  if (leituraInstalado?.versao === versaoCacheInstalado) return leituraInstalado.promessa;

  const versao = versaoCacheInstalado;
  const promessa = db.usuario.count().then((total) => {
    const valor = total > 0;
    if (versao === versaoCacheInstalado) {
      cacheInstalado = { valor, expiraEm: Date.now() + (valor ? TTL_INSTALADO_MS : TTL_INSTALADO_NEGATIVO_MS) };
      erroCacheInstalado = null;
    }
    return valor;
  }).catch((erro: unknown) => {
    if (versao === versaoCacheInstalado) erroCacheInstalado = { erro, expiraEm: Date.now() + TTL_ERRO_INSTALADO_MS };
    throw erro;
  }).finally(() => {
    if (leituraInstalado?.versao === versao) leituraInstalado = null;
  });
  leituraInstalado = { versao, promessa };
  return promessa;
}

export async function marcarPasso(passo: string) {
  const feitos = await lerJson<{ passos: string[] }>("instalacao", { passos: [] });
  if (!feitos.passos.includes(passo)) feitos.passos.push(passo);
  await gravar("instalacao", JSON.stringify(feitos));
}
export const passosFeitos = async () => (await lerJson<{ passos: string[] }>("instalacao", { passos: [] })).passos;
