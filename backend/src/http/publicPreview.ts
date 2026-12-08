import type { NextApiRequest, NextApiResponse } from "next";
import { isIP } from "node:net";

import { renderizarPrevia } from "@/backend/application/previews";
import { withRequestContext } from "@/backend/config/requestContext";
import { usuarioAtual } from "@/backend/config/session";
import { paginaSimples, respostaHtmlIsolada } from "@/backend/http/safeHtml";

const LIMITES_PREVIA = new Map<string, { tentativas: number; expiraEm: number }>();
let chamadasLimite = 0;
const JANELA_PREVIA_MS = 15 * 60_000;
const MAX_PREVIAS_POR_IP = 120;

function excedeuLimite(req: NextApiRequest): boolean {
  const cabecalho = req.headers["cf-connecting-ip"];
  const ip = (Array.isArray(cabecalho) ? cabecalho[0] : cabecalho)?.trim();
  if (!ip || !isIP(ip)) return false;

  const agora = Date.now();
  if (++chamadasLimite % 128 === 0) {
    for (const [endereco, limite] of LIMITES_PREVIA) if (limite.expiraEm <= agora) LIMITES_PREVIA.delete(endereco);
    while (LIMITES_PREVIA.size > 5000) LIMITES_PREVIA.delete(LIMITES_PREVIA.keys().next().value!);
  }

  const limite = LIMITES_PREVIA.get(ip);
  if (limite && limite.expiraEm > agora && limite.tentativas >= MAX_PREVIAS_POR_IP) return true;
  LIMITES_PREVIA.set(ip, limite && limite.expiraEm > agora
    ? { tentativas: limite.tentativas + 1, expiraEm: limite.expiraEm }
    : { tentativas: 1, expiraEm: agora + JANELA_PREVIA_MS });
  return false;
}

export default async function previaPublica(req: NextApiRequest, res: NextApiResponse) {
  return withRequestContext(req, res, async () => {
    if (excedeuLimite(req)) {
      res.setHeader("Retry-After", String(JANELA_PREVIA_MS / 1000));
      return res.status(429).json({ erro: "Muitas consultas. Tente novamente mais tarde." });
    }
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      res.status(405).end();
      return;
    }

    const slug = Array.isArray(req.query.slug) ? req.query.slug[0] : req.query.slug;
    const html = slug ? await renderizarPrevia(slug, !(await usuarioAtual())) : null;
    const resposta = html === null
      ? respostaHtmlIsolada(paginaSimples("Página não encontrada", "Este link não existe ou foi retirado."), 404)
      : html === "expirada"
        ? respostaHtmlIsolada(paginaSimples("Prévia expirada", "Esta prévia ficou no ar pelo tempo combinado. Peça um link novo."), 410)
        : respostaHtmlIsolada(html);

    resposta.headers.forEach((valor, chave) => res.setHeader(chave, valor));
    res.status(resposta.status).send(await resposta.text());
  });
}
