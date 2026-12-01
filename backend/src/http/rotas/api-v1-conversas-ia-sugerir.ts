import { z } from "zod";

import { corpo, erro, ok, rota } from "@/backend/http/api";
import { responderAgora } from "@/backend/application/agente-ia";


/** A IA conectada escreve a próxima mensagem para um negócio (não envia). */
export const POST = rota(async (req) => {
  const d = await corpo(req, z.object({ negocioId: z.string().min(1) }));
  try {
    const r = await responderAgora(d.negocioId, { forcarRascunho: true });
    return ok({ acao: r.feito, texto: r.texto ?? null, nota: r.mensagem });
  } catch (e) {
    return erro(409, "ia_indisponivel", e instanceof Error ? e.message : String(e));
  }
});
