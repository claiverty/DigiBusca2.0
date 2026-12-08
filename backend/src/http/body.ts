/** Lê um corpo HTTP com limite antes de alocar todo o conteúdo em memória. */
export async function lerBytesLimitados(req: Request, limite: number): Promise<Uint8Array | null> {
  if (!Number.isSafeInteger(limite) || limite < 0) throw new Error("Limite de corpo inválido.");
  const informado = req.headers.get("content-length");
  if (informado !== null) {
    if (!/^\d+$/.test(informado) || Number(informado) > limite) {
      await req.body?.cancel().catch(() => undefined);
      return null;
    }
  }

  const leitor = req.body?.getReader();
  if (!leitor) return new Uint8Array();
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > limite) {
        await leitor.cancel().catch(() => undefined);
        return null;
      }
      partes.push(value);
    }
  } finally {
    leitor.releaseLock();
  }

  const corpo = new Uint8Array(total);
  let deslocamento = 0;
  for (const parte of partes) {
    corpo.set(parte, deslocamento);
    deslocamento += parte.byteLength;
  }
  return corpo;
}

export async function lerTextoLimitado(req: Request, limite: number): Promise<string | null> {
  const corpo = await lerBytesLimitados(req, limite);
  return corpo === null ? null : new TextDecoder().decode(corpo);
}

export async function lerJsonLimitado<T>(req: Request, limite: number): Promise<{ ok: true; valor: T } | { ok: false; status: 400 | 413 }> {
  const texto = await lerTextoLimitado(req, limite);
  if (texto === null) return { ok: false, status: 413 };
  try {
    return { ok: true, valor: JSON.parse(texto || "{}") as T };
  } catch {
    return { ok: false, status: 400 };
  }
}

export async function lerFormLimitado(req: Request, limite: number): Promise<FormData | null> {
  const corpo = await lerBytesLimitados(req, limite);
  if (corpo === null) return null;
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  headers.delete("transfer-encoding");
  const bytes = new ArrayBuffer(corpo.byteLength);
  new Uint8Array(bytes).set(corpo);
  return new Request(req.url, { method: req.method, headers, body: bytes }).formData();
}
