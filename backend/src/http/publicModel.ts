import type { NextApiRequest, NextApiResponse } from "next";

import { db } from "@/backend/data/firestore";
import { paginaSimples, respostaHtmlIsolada } from "@/backend/http/safeHtml";
import { aplicarTrocas, normalizarIconesModelo, preencher, VARIAVEIS, type Troca } from "@/backend/application/previewModels";
import { withRequestContext } from "@/backend/config/requestContext";
import { usuarioAtual } from "@/backend/config/session";

export default async function modeloPublico(req: NextApiRequest, res: NextApiResponse) {
  return withRequestContext(req, res, async () => {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      res.status(405).end();
      return;
    }

    if (!(await usuarioAtual())) {
      const resposta = respostaHtmlIsolada(paginaSimples("Entre no painel", "Faça login para ver o modelo."), 401);
      resposta.headers.forEach((valor, chave) => res.setHeader(chave, valor));
      res.status(resposta.status).send(await resposta.text());
      return;
    }

    const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
    const m = id ? await db.modelo.findUnique({ where: { id } }) : null;
    if (!m) {
      const resposta = respostaHtmlIsolada(paginaSimples("Modelo não encontrado", ""), 404);
      resposta.headers.forEach((valor, chave) => res.setHeader(chave, valor));
      res.status(resposta.status).send(await resposta.text());
      return;
    }

    let trocas: Troca[] = [];
    try {
      trocas = JSON.parse(m.trocas);
    } catch {
      /* sem trocas */
    }
    let proprio: Record<string, string> = {};
    try {
      proprio = JSON.parse(m.exemplo);
    } catch {
      /* sem exemplo próprio */
    }
    const exemplo = { ...Object.fromEntries(VARIAVEIS.map((v) => [v.id, v.exemplo])), ...proprio };
    const html = preencher(aplicarTrocas(normalizarIconesModelo(m.html), trocas), new Proxy(exemplo as Record<string, string>, { get: (o, k: string) => o[k] ?? `[${k}]` }));
    const resposta = respostaHtmlIsolada(html);
    resposta.headers.forEach((valor, chave) => res.setHeader(chave, valor));
    res.status(resposta.status).send(await resposta.text());
  });
}
