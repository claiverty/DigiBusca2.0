import { cache } from "react";

import { assinar, iguais } from "@/backend/config/cripto";
import { instalado } from "@/backend/config/app";
import { getRequestContext } from "@/backend/config/request-context";
import { db } from "@/backend/data/firestore";

const COOKIE = "digibusca_sessao";
const DURACAO_S = 60 * 60 * 24 * 30;
const SECURE = process.env.NODE_ENV === "production" && !process.env.APP_URL?.startsWith("http://");

export class LoginNecessario extends Error {
  constructor(readonly destino: "/entrar" | "/instalar") {
    super(`É necessário entrar. Destino: ${destino}`);
    this.name = "LoginNecessario";
  }
}

function lerCookieDoCabecalho(cabecalho: string | undefined, nome: string): string | undefined {
  if (!cabecalho) return undefined;
  for (const parte of cabecalho.split(";")) {
    const separador = parte.indexOf("=");
    if (separador < 0 || parte.slice(0, separador).trim() !== nome) continue;
    const valor = parte.slice(separador + 1).trim();
    try {
      return decodeURIComponent(valor);
    } catch {
      return valor;
    }
  }
  return undefined;
}

function gravarCookieNoContexto(valor: string, maxAge: number, expira?: Date): boolean {
  const res = getRequestContext()?.res;
  if (!res) return false;

  const opcoes = [`${COOKIE}=${encodeURIComponent(valor)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAge}`];
  if (SECURE) opcoes.push("Secure");
  if (expira) opcoes.push(`Expires=${expira.toUTCString()}`);

  const atual = res.getHeader("Set-Cookie");
  const cookiesExistentes = Array.isArray(atual) ? atual.map(String) : atual === undefined ? [] : [String(atual)];
  res.setHeader("Set-Cookie", [...cookiesExistentes, opcoes.join("; ")]);
  return true;
}

async function lerCookieSessao(): Promise<string | undefined> {
  const contexto = getRequestContext();
  return contexto ? lerCookieDoCabecalho(contexto.req.headers.cookie, COOKIE) : undefined;
}

/** Cookie: id.versao.expira.assinatura (HMAC com o segredo do sistema). */
export async function abrirSessao(usuarioId: string, versao: number) {
  const expira = Math.floor(Date.now() / 1000) + DURACAO_S;
  const corpo = `${usuarioId}.${versao}.${expira}`;
  const valor = `${corpo}.${await assinar(corpo)}`;
  if (!gravarCookieNoContexto(valor, DURACAO_S)) throw new Error("Não há uma resposta HTTP ativa para iniciar a sessão.");
}

export async function fecharSessao() {
  if (!gravarCookieNoContexto("", 0, new Date(0))) throw new Error("Não há uma resposta HTTP ativa para encerrar a sessão.");
}

export const usuarioAtual = cache(async () => {
  const valor = await lerCookieSessao();
  if (!valor) return null;
  const [id, versao, expira, sig] = valor.split(".");
  if (!id || !versao || !expira || !sig) return null;
  if (Number(expira) < Date.now() / 1000) return null;
  if (!iguais(sig, await assinar(`${id}.${versao}.${expira}`))) return null;
  const u = await db.usuario.findUnique({ where: { id }, select: { id: true, nome: true, email: true, versaoSessao: true } });
  if (!u || u.versaoSessao !== Number(versao)) return null;
  return { id: u.id, nome: u.nome, email: u.email };
});

/** Para páginas e ações do painel: sem instalação vai para /instalar, sem login para /entrar. */
export async function exigirUsuario() {
  const u = await usuarioAtual();
  if (u) return u;
  const destino = (await instalado()) ? "/entrar" : "/instalar";
  throw new LoginNecessario(destino);
}
