import { z } from "zod";

import { corpo, ok, rota } from "@/backend/http/api";
import { checarTexto } from "@/backend/application/lista-negra";


export const POST = rota(async (req) => {
  const { texto } = await corpo(req, z.object({ texto: z.string().max(20_000) }));
  const { ok: limpo, ...resto } = await checarTexto(texto);
  return ok({ limpo, ...resto });
});
