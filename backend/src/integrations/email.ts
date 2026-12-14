import { fetchIntegracao } from "@/backend/http/endpointFetch";
import { ativo, configGeral, NOME_SISTEMA_PADRAO } from "@/backend/config/app";
import { db } from "@/backend/data/database";

function enderecoDoRemetente(remetente: string) {
  return remetente.match(/<([^<>]+)>/)?.[1]?.trim() || remetente.trim();
}

function nomeSeguro(nome: string) {
  return nome.replace(/[\u0000-\u001f\u007f<>\"]+/g, " ").trim() || NOME_SISTEMA_PADRAO;
}

function escaparHtml(texto: string) {
  return texto.replace(/[&<>"']/g, (caractere) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[caractere]!);
}

export class EmailIndisponivel extends Error {}

export async function enviarEmail(para: string, assunto: string, html: string, textoPlano?: string, nomeApp?: string) {
  const r = await ativo("email");
  if (!r?.valores.apiKey) throw new EmailIndisponivel("E-mail não configurado (Conexões → E-mail).");
  const nome = nomeSeguro(nomeApp || (await configGeral()).nomeSistema);
  const endereco = enderecoDoRemetente(String(r.valores.remetente || "onboarding@resend.dev"));
  const from = `${nome} <${endereco}>`;
  const resp = await fetchIntegracao("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${r.valores.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      from,
      to: [para],
      subject: assunto,
      html: `<div style="font:15px/1.6 -apple-system,Segoe UI,sans-serif;color:#151515;max-width:520px">${html}<p style="color:#777;font-size:13px;margin-top:32px">${escaparHtml(nome)}</p></div>`,
      ...(textoPlano ? { text: `${textoPlano}\n\n${nome}` } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!resp.ok) throw new Error(`Resend respondeu ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
}

/** Aviso para todos os usuários do painel (pagamento recebido etc.). */
export async function enviarEmailAdmin(assunto: string, html: string) {
  const usuarios = await db.usuario.findMany({ select: { email: true } });
  for (const u of usuarios) await enviarEmail(u.email, assunto, html);
}
