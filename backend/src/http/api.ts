
import { z } from "zod";

import { aleatorio, sha256 } from "@/backend/config/crypto";
import { db } from "@/backend/data/database";
import { usuarioAtual } from "@/backend/config/session";
import { lerTextoLimitado } from "@/backend/http/body";

const LIMITE_CORPO_API = 2 * 1024 * 1024;

/**
 * API para agentes (/api/v1). Autenticação: Authorization: Bearer dgb_…
 * (ou a sessão do painel, para testar no navegador). Respostas sempre
 * { ok: true, ...dados } ou { ok: false, erro, mensagem }.
 */

export type Quem = { tipo: "chave"; chaveId: string; nome: string } | { tipo: "painel"; nome: string };

export const ok = (dados: Record<string, unknown> = {}, status = 200) => Response.json({ ok: true, ...dados }, { status });
export const erro = (status: number, codigo: string, mensagem: string, extra: Record<string, unknown> = {}) =>
  Response.json({ ok: false, erro: codigo, mensagem, ...extra }, { status });

export async function novaChave(nome: string) {
  const segredo = `dgb_${aleatorio(24).replace(/[^A-Za-z0-9]/g, "")}`;
  const c = await db.chaveApi.create({ data: { nome: nome.slice(0, 60), prefixo: segredo.slice(0, 10), hash: sha256(segredo) } });
  return { id: c.id, nome: c.nome, chave: segredo };
}

async function identificar(req: Request): Promise<Quem | null> {
  const h = req.headers.get("authorization") ?? "";
  const m = h.match(/^Bearer\s+(dgb_[A-Za-z0-9]+)$/);
  if (m) {
    const c = await db.chaveApi.findUnique({ where: { hash: sha256(m[1]) } });
    if (!c || !c.ativa) return null;
    void db.chaveApi.update({ where: { id: c.id }, data: { ultimoUsoEm: new Date(), chamadas: { increment: 1 } } }).catch(() => null);
    return { tipo: "chave", chaveId: c.id, nome: c.nome };
  }
  const u = await usuarioAtual();
  return u ? { tipo: "painel", nome: u.nome } : null;
}

/** Autor dos eventos: a chave aparece com o nome dela (ex.: "Claude Code"). */
export const autorDe = (q: Quem) => (q.tipo === "chave" ? { agente: "AGENTE", agenteNome: q.nome } : { agente: "VOCE", agenteNome: q.nome });

function origemValida(req: Request): boolean {
  const host = req.headers.get("host");
  const origemInformada = req.headers.get("origin") ?? req.headers.get("referer");
  if (!host || !origemInformada) return false;

  try {
    const encaminhado = req.headers.get("x-forwarded-proto")?.split(",", 1)[0]?.trim();
    const protocolo = encaminhado === "http" || encaminhado === "https"
      ? encaminhado
      : new URL(req.url).protocol.slice(0, -1);
    if (protocolo !== "http" && protocolo !== "https") return false;
    return new URL(origemInformada).origin === new URL(`${protocolo}://${host}`).origin;
  } catch {
    return false;
  }
}

const METODOS_SEM_ESCRITA = new Set(["GET", "HEAD", "OPTIONS"]);

type Ctx<P> = { params: Promise<P> };

export function rota<P = Record<string, string>>(fn: (req: Request, quem: Quem, params: P) => Promise<Response>) {
  return async (req: Request, ctx: Ctx<P>) => {
    const quem = await identificar(req);
    if (!quem) return erro(401, "nao_autorizado", "Mande Authorization: Bearer dgb_… (crie a chave no painel em API).", {});
    if (quem.tipo === "painel" && !METODOS_SEM_ESCRITA.has(req.method.toUpperCase()) && !origemValida(req)) {
      return erro(403, "origem_invalida", "A origem da solicitação não foi validada.");
    }
    try {
      return await fn(req, quem, await ctx.params);
    } catch (e) {
      if (e instanceof ErroApi) return erro(e.status, e.codigo, e.message, e.extra);
      if (e instanceof z.ZodError) return erro(400, "parametros_invalidos", "Parâmetros inválidos.", { problemas: e.issues.map((i) => ({ campo: i.path.join("."), mensagem: i.message })) });
      console.error("[api]", e);
      return erro(500, "erro_interno", "Erro interno.");
    }
  };
}

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(mensagem);
  }
}

export async function corpo<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const bruto = await lerTextoLimitado(req, LIMITE_CORPO_API);
  if (bruto === null) throw new ErroApi(413, "corpo_muito_grande", "O corpo da solicitação excede o limite permitido.");
  let dado: unknown;
  try {
    dado = JSON.parse(bruto);
  } catch {
    throw new ErroApi(400, "json_invalido", "O corpo precisa ser JSON.");
  }
  return schema.parse(dado);
}
