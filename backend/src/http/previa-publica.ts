import type { NextApiRequest, NextApiResponse } from "next";

import { renderizarPrevia } from "@/backend/application/previews";
import { withRequestContext } from "@/backend/config/request-context";
import { usuarioAtual } from "@/backend/config/sessao";
import { paginaSimples, respostaHtmlIsolada } from "@/backend/http/html-seguro";

export default async function previaPublica(req: NextApiRequest, res: NextApiResponse) {
  return withRequestContext(req, res, async () => {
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
