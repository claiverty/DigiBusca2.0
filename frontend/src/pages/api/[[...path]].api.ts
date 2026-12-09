import { Readable } from "node:stream";
import type { NextApiRequest, NextApiResponse } from "next";

import executarAcaoPainel from "@/backend/http/panelActions";
import exibirModelo from "@/backend/http/publicModel";
import exibirPrevia from "@/backend/http/publicPreview";
import { withRequestContext } from "@/backend/config/requestContext";
import { despacharApi } from "@/backend/http/apiDispatcher";

const CABECALHOS_SALTO = new Set([
  "connection",
  "content-length",
  "expect",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function primeiro(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

function caminho(req: NextApiRequest): string {
  return new URL(req.url ?? "/", "http://localhost").pathname.replace(/\/+$/, "") || "/";
}

function aguardarEscoamento(res: NextApiResponse): Promise<void> {
  return new Promise((resolve) => {
    const limpar = () => {
      res.off("drain", limpar);
      res.off("close", limpar);
      resolve();
    };
    res.once("drain", limpar);
    res.once("close", limpar);
  });
}

function criarRequestWeb(req: NextApiRequest): Request {
  const host = primeiro(req.headers["x-forwarded-host"]) ?? primeiro(req.headers.host) ?? "localhost";
  const proto = primeiro(req.headers["x-forwarded-proto"]);
  const protocolo = proto === "http" || proto === "https"
    ? proto
    : (req.socket as typeof req.socket & { encrypted?: boolean }).encrypted ? "https" : "http";
  const url = new URL(req.url ?? "/", `${protocolo}://${host}`);
  const headers = new Headers();

  for (const [nome, valor] of Object.entries(req.headers)) {
    if (CABECALHOS_SALTO.has(nome.toLowerCase()) || valor === undefined) continue;
    if (Array.isArray(valor)) {
      for (const item of valor) headers.append(nome, item);
    } else {
      headers.set(nome, valor);
    }
  }

  const method = (req.method ?? "GET").toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : Readable.toWeb(req) as ReadableStream<Uint8Array>;
  const init = { method, headers, ...(body ? { body, duplex: "half" } : {}) } as RequestInit & { duplex?: "half" };
  return new Request(url, init);
}

async function enviarResposta(resposta: Response, res: NextApiResponse, semCorpo = false): Promise<void> {
  resposta.headers.forEach((valor, nome) => res.setHeader(nome, valor));
  const cookies = (resposta.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.();
  if (cookies?.length) res.setHeader("Set-Cookie", cookies);
  res.status(resposta.status);
  if (semCorpo || resposta.status === 204 || resposta.status === 304) {
    res.end();
    return;
  }
  if (resposta.headers.get("content-type")?.includes("application/x-ndjson") && resposta.body) {
    res.status(resposta.status);
    const leitor = resposta.body.getReader();
    const aoFechar = () => { void leitor.cancel().catch(() => undefined); };
    res.on("close", aoFechar);
    try {
      while (true) {
        const { done, value } = await leitor.read();
        if (done) break;
        if (!res.write(Buffer.from(value))) await aguardarEscoamento(res);
        if (res.destroyed) break;
      }
    } finally {
      res.off("close", aoFechar);
      leitor.releaseLock();
      if (!res.destroyed && !res.writableEnded) res.end();
    }
    return;
  }
  res.send(Buffer.from(await resposta.arrayBuffer()));
}

async function tratarEndpointEspecial(req: NextApiRequest, res: NextApiResponse): Promise<boolean> {
  const pathname = caminho(req);
  if (pathname === "/api/acoes") {
    await executarAcaoPainel(req, res);
    return true;
  }

  const previa = pathname.match(/^\/(?:api\/publico\/previa|p)\/([^/]+)$/);
  if (previa) {
    req.query = { ...req.query, slug: decodeURIComponent(previa[1]) };
    await exibirPrevia(req, res);
    return true;
  }

  const modelo = pathname.match(/^\/(?:api\/publico\/modelo|ver-modelo)\/([^/]+)$/);
  if (modelo) {
    req.query = { ...req.query, id: decodeURIComponent(modelo[1]) };
    await exibirModelo(req, res);
    return true;
  }

  return false;
}

export const config = {
  api: { bodyParser: false, responseLimit: false },
  maxDuration: 300,
};

export default async function api(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  try {
    if (await tratarEndpointEspecial(req, res)) return;
    await withRequestContext(req, res, async () => {
      const request = criarRequestWeb(req);
      const resposta = await despacharApi(request);
      await enviarResposta(resposta, res, request.method === "HEAD");
    });
  } catch (erro) {
    console.error("[api] Falha ao tratar a solicitação.", erro);
    if (res.headersSent) return res.end();
    return res.status(500).json({ ok: false, erro: "erro_interno", mensagem: "Erro interno." });
  }
}
