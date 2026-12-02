import { z } from "zod";

import { autorDe, corpo, ok, rota } from "@/backend/http/api";
import { avulsaParaNegocio } from "@/backend/application/conversation";


/** Põe a conversa avulsa na esteira: vira negócio, com as mensagens. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ nome: z.string().trim().max(120).optional() }));
  return ok({ negocioId: await avulsaParaNegocio(id, d.nome ?? null, autorDe(quem)) }, 201);
});
