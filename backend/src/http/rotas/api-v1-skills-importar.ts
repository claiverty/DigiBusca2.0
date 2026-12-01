import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/backend/http/api";
import { importarGithub } from "@/backend/application/skills";


export const POST = rota(async (req) => {
  const d = await corpo(req, z.object({ repo: z.string().url(), token: z.string().optional() }));
  try {
    return ok(await importarGithub(d.repo, d.token));
  } catch (e) {
    throw new ErroApi(400, "importacao_falhou", e instanceof Error ? e.message : String(e));
  }
});
