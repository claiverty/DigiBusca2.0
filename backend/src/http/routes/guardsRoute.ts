import { z } from "zod";

import { corpo, ok, rota } from "@/backend/http/api";
import { lerTravas, salvarTrava, type IdTrava } from "@/backend/application/guards";


export const GET = rota(async () => ok({ travas: await lerTravas() }));

/** Muda uma trava: { id, ligado?, ...valores dela }. */
export const PUT = rota(async (req) => {
  const d = await corpo(
    req,
    z
      .object({ id: z.enum(["pausa", "modoTeste", "limiteDia", "prospeccoesDia", "espacamento", "horario", "iaPorConversa", "iaPorDia", "iaAtraso", "teto"]), ligado: z.boolean().optional() })
      .catchall(z.unknown()),
  );
  const { id, ...resto } = d;
  return ok({ trava: await salvarTrava(id as IdTrava, resto as never) });
});
