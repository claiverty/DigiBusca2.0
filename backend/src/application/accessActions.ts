import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { isIP } from "node:net";
import { z } from "zod";

import type { Resultado } from "@/backend/application/result";
import { enderecoPublico, instalado, invalidarCacheInstalado, salvarGeral } from "@/backend/config/app";
import { aleatorio, conferirSenha, hashSenha, sha256 } from "@/backend/config/crypto";
import { db } from "@/backend/data/database";
import { obterFirebaseAdminApp } from "@/backend/data/firebaseAdmin";
import { EmailIndisponivel, enviarEmail } from "@/backend/integrations/email";
import { semear } from "@/backend/data/seed";
import { abrirSessao, fecharSessao } from "@/backend/config/session";
import { RedirecionarPagina } from "@/backend/application/redirects";
import { tokenInstalacaoValido } from "@/backend/application/bootstrap";
import { getRequestContext } from "@/backend/config/requestContext";

const senhaForte = z.string().min(8, "A senha precisa de 8 caracteres ou mais.").max(200);
const emailValido = z.string().trim().toLowerCase().max(254).email();

const tentativas = new Map<string, { n: number; ate: number }>();
let chamadasDeFreio = 0;
function freio(chave: string | null, opcoes: { porEmail?: boolean; porIp?: boolean } = {}) {
  const porEmail = opcoes.porEmail ?? true;
  const porIp = opcoes.porIp ?? true;
  const agora = Date.now();
  if (++chamadasDeFreio % 128 === 0) {
    for (const [id, tentativa] of tentativas) if (tentativa.ate <= agora) tentativas.delete(id);
    while (tentativas.size > 10_000) tentativas.delete(tentativas.keys().next().value!);
  }

  const ctx = getRequestContext();
  const cabecalhoIp = ctx?.req.headers["cf-connecting-ip"] ?? ctx?.req.headers["x-forwarded-for"];
  const ipBruto = Array.isArray(cabecalhoIp) ? cabecalhoIp[0] : cabecalhoIp;
  const ip = (ipBruto ? ipBruto.split(",")[0] : ctx?.req.socket?.remoteAddress) ?? "";
  const limites: { id: string; max: number }[] = [];
  if (porEmail && chave) limites.push({ id: `email:${sha256(chave)}`, max: 8 });
  if (porIp && ip && isIP(ip.trim())) limites.push({ id: `ip:${ip.trim()}`, max: 60 });

  for (const limite of limites) {
    const atual = tentativas.get(limite.id);
    if (atual && atual.ate > agora && atual.n >= limite.max) return false;
  }
  for (const limite of limites) {
    const atual = tentativas.get(limite.id);
    if (!atual && tentativas.size >= 10_000) tentativas.delete(tentativas.keys().next().value!);
    tentativas.set(limite.id, atual && atual.ate > agora
      ? { n: atual.n + 1, ate: atual.ate }
      : { n: 1, ate: agora + 15 * 60_000 });
  }
  return true;
}

export async function instalar(_: Resultado, f: FormData): Promise<Resultado> {
  if (await instalado()) return { ok: false, mensagem: "Este sistema já foi instalado. Entre com a sua conta." , ir: "/entrar" };
  if (!freio(null, { porEmail: false })) return { ok: false, mensagem: "Muitas tentativas. Aguarde 15 minutos." };
  if (!tokenInstalacaoValido(f.get("setupToken"))) return { ok: false, mensagem: "Código de instalação inválido ou não configurado." };
  const r = z
    .object({
      nome: z.string().trim().min(2, "Diga seu nome.").max(80),
      email: emailValido,
      senha: senhaForte,
      sistema: z.string().trim().max(40).optional(),
    })
    .safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const u = await db.usuario.create({ data: { nome: r.data.nome, email: r.data.email, senhaHash: await hashSenha(r.data.senha) } });
  invalidarCacheInstalado();
  if (r.data.sistema) await salvarGeral({ nomeSistema: r.data.sistema });
  await semear();
  await abrirSessao(u.id, u.versaoSessao);
  throw new RedirecionarPagina("/configurar/checkout");
}

export async function entrar(_: Resultado, f: FormData): Promise<Resultado> {
  const validacaoEmail = emailValido.safeParse(String(f.get("email") ?? ""));
  const senha = String(f.get("senha") ?? "");
  if (!validacaoEmail.success || senha.length > 200) return { ok: false, mensagem: "E-mail ou senha não conferem." };
  const email = validacaoEmail.data;
  if (!freio(`login:${email}`)) return { ok: false, mensagem: "Muitas tentativas. Espere 15 minutos." };
  const u = await db.usuario.findUnique({ where: { email } });
  if (!u || !(await conferirSenha(senha, u.senhaHash))) return { ok: false, mensagem: "E-mail ou senha não conferem." };
  await abrirSessao(u.id, u.versaoSessao);
  tentativas.delete(`email:${sha256(`login:${email}`)}`);
  throw new RedirecionarPagina("/");
}

export async function entrarComGoogle(idToken: unknown, setupToken?: unknown): Promise<Resultado> {
  if (typeof idToken !== "string" || idToken.length < 100 || idToken.length > 10_000) {
    return { ok: false, mensagem: "Não consegui validar sua conta Google. Tente novamente." };
  }
  if (!freio(null, { porEmail: false })) return { ok: false, mensagem: "Muitas tentativas. Espere 15 minutos." };

  let identidade: DecodedIdToken;
  try {
    identidade = await getAuth(obterFirebaseAdminApp()).verifyIdToken(idToken, true);
  } catch {
    return { ok: false, mensagem: "Não consegui validar sua conta Google. Tente novamente." };
  }

  const email = typeof identidade.email === "string" ? identidade.email.trim().toLowerCase() : "";
  const provedor = (identidade.firebase as { sign_in_provider?: unknown } | undefined)?.sign_in_provider;
  if (!email || identidade.email_verified !== true || provedor !== "google.com") {
    return { ok: false, mensagem: "Use uma conta Google com e-mail verificado." };
  }
  if (!freio(`login:${email}`, { porIp: false })) return { ok: false, mensagem: "Muitas tentativas. Espere 15 minutos." };

  let u = await db.usuario.findUnique({ where: { email } });
  if (!u) {
    if (await instalado()) return { ok: false, mensagem: "Esta conta Google ainda não tem acesso ao DigiBusca." };
    if (!tokenInstalacaoValido(setupToken)) return { ok: false, mensagem: "Código de instalação inválido ou não configurado." };
    const nome = typeof identidade.name === "string" && identidade.name.trim()
      ? identidade.name.trim().slice(0, 80)
      : email.split("@")[0].slice(0, 80);
    u = await db.usuario.create({ data: { nome, email, senhaHash: await hashSenha(aleatorio(32)) } });
    invalidarCacheInstalado();
    await semear();
    await abrirSessao(u.id, u.versaoSessao);
    tentativas.delete(`email:${sha256(`login:${email}`)}`);
    throw new RedirecionarPagina("/configurar/checkout");
  }

  await abrirSessao(u.id, u.versaoSessao);
  tentativas.delete(`email:${sha256(`login:${email}`)}`);
  throw new RedirecionarPagina("/");
}

export async function pedirNovaSenha(_: Resultado, f: FormData): Promise<Resultado> {
  const neutro: Resultado = { ok: true, mensagem: "Se esse e-mail tem conta, o link chegou. Vale por 1 hora." };
  const validacaoEmail = emailValido.safeParse(String(f.get("email") ?? ""));
  if (!validacaoEmail.success) return neutro;
  const email = validacaoEmail.data;
  if (!freio(`senha:${email}`)) return neutro;
  const u = await db.usuario.findUnique({ where: { email } });
  if (!u) return neutro;
  const token = aleatorio(32);
  await db.tokenSenha.create({ data: { usuarioId: u.id, hash: sha256(token), expiraEm: new Date(Date.now() + 3_600_000) } });
  const link = `${await enderecoPublico()}/redefinir/${token}`;
  try {
    await enviarEmail(u.email, "Trocar a senha", `<p>Para criar uma senha nova, abra o link (vale por 1 hora):</p><p><a href="${link}">${link}</a></p><p>Se não foi você, ignore este e-mail.</p>`);
  } catch (e) {
    if (e instanceof EmailIndisponivel) {
      if (process.env.NODE_ENV !== "production") {
        // Sem e-mail configurado em dev: o link vai para o terminal de quem roda o sistema.
        console.log(`\n[senha] E-mail não configurado. Link para ${u.email}:\n${link}\n`);
      }
      return { ok: true, mensagem: "O e-mail ainda não está configurado. Use npm run senha no servidor para gerar um novo acesso." };
    }
    console.error("[senha]", e);
    return { ok: false, mensagem: "Não consegui enviar o e-mail. Confira o Resend em Conexões." };
  }
  return neutro;
}

export async function redefinirSenha(_: Resultado, f: FormData): Promise<Resultado> {
  const token = String(f.get("token") ?? "");
  if (token.length > 256) return { ok: false, mensagem: "Link vencido ou já usado. Peça outro." };
  if (!freio(token ? `redefinir:${token.slice(0, 16)}` : null, { porEmail: !!token })) {
    return { ok: false, mensagem: "Muitas tentativas. Espere 15 minutos." };
  }
  const r = senhaForte.safeParse(String(f.get("senha") ?? ""));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const agora = new Date();
  const hash = sha256(token);
  const novaSenhaHash = await hashSenha(r.data);
  const u = await db.$transaction(async (tx) => {
    const t = await tx.tokenSenha.findUnique({ where: { hash } });
    if (!t || t.usadoEm || t.expiraEm < agora) return null;
    const marcado = await tx.tokenSenha.updateMany({ where: { id: t.id, usadoEm: null }, data: { usadoEm: agora } });
    if (!marcado.count) return null;
    return tx.usuario.update({ where: { id: t.usuarioId }, data: { senhaHash: novaSenhaHash, versaoSessao: { increment: 1 } } });
  });
  if (!u) return { ok: false, mensagem: "Link vencido ou já usado. Peça outro." };
  await abrirSessao(u.id, u.versaoSessao);
  throw new RedirecionarPagina("/");
}

export async function sair(): Promise<void> {
  await fecharSessao();
  throw new RedirecionarPagina("/entrar");
}
