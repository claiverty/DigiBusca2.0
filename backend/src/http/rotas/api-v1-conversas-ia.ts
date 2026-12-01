import { z } from "zod";

import { corpo, ok, rota } from "@/backend/http/api";
import { lerAgente, salvarAgente } from "@/backend/application/config-ia";
import { iaLigada } from "@/backend/integrations/modelo-ia";
import { vozLigada } from "@/backend/integrations/voz";


export const GET = rota(async () => ok({ ia: await lerAgente(), provedorIa: await iaLigada(), provedorVoz: await vozLigada() }));

export const PUT = rota(async (req) => {
  const d = await corpo(
    req,
    z.object({
      modo: z.enum(["desligado", "rascunho", "automatico"]).optional(),
      voz: z.enum(["nunca", "espelhar", "sempre"]).optional(),
      instrucoes: z.string().max(6000).optional(),
      limitePorConversa: z.number().int().min(1).max(50).optional(),
      limiteDia: z.number().int().min(1).max(1000).optional(),
      atrasoMinSeg: z.number().int().min(5).max(600).optional(),
      atrasoMaxSeg: z.number().int().min(5).max(900).optional(),
    }),
  );
  return ok({ ia: await salvarAgente(d) });
});
