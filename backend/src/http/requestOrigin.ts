type RequestOrigin = Pick<Request, "headers" | "url">;

/**
 * Confere a origem de uma ação do painel.
 * Em produção, APP_URL é a origem pública canônica; o Host pode ser o domínio
 * interno do backend quando a chamada passa pelo Worker da Cloudflare.
 */
export function origemDaRequisicaoValida(req: RequestOrigin, appUrl = process.env.APP_URL ?? ""): boolean {
  let esperada: string | null = null;
  const configurada = appUrl.trim();

  if (configurada) {
    try {
      const url = new URL(configurada);
      if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return false;
      esperada = url.origin;
    } catch {
      return false;
    }
  } else {
    const host = req.headers.get("host");
    if (!host) return false;

    const encaminhado = req.headers.get("x-forwarded-proto")?.split(",", 1)[0]?.trim();
    const protocolo = encaminhado === "http" || encaminhado === "https"
      ? encaminhado
      : new URL(req.url).protocol.slice(0, -1);
    if (protocolo !== "http" && protocolo !== "https") return false;

    try {
      const url = new URL(`${protocolo}://${host}`);
      if (url.username || url.password) return false;
      esperada = url.origin;
    } catch {
      return false;
    }
  }

  const informada = req.headers.get("origin") ?? req.headers.get("referer");
  if (!esperada || !informada) return false;
  try {
    return new URL(informada).origin === esperada;
  } catch {
    return false;
  }
}
