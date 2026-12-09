/** Lê JSON Lines sem esperar o corpo inteiro, entregando cada evento conforme chega. */
export async function lerNdjson<T>(
  corpo: ReadableStream<Uint8Array>,
  aoEvento: (evento: T) => void | Promise<void>,
): Promise<void> {
  const leitor = corpo.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processarLinha = async (linha: string) => {
    const texto = linha.trim();
    if (texto) await aoEvento(JSON.parse(texto) as T);
  };

  try {
    while (true) {
      const { done, value } = await leitor.read();
      buffer += decoder.decode(value, { stream: !done });
      const linhas = buffer.split("\n");
      buffer = linhas.pop() ?? "";
      for (const linha of linhas) await processarLinha(linha);
      if (done) break;
    }
    if (buffer.trim()) await processarLinha(buffer);
  } catch (erro) {
    await leitor.cancel(erro).catch(() => undefined);
    throw erro;
  } finally {
    leitor.releaseLock();
  }
}
