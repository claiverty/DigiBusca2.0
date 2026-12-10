import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/backend/http/api";
import { conferirSenha, hashSenha } from "@/backend/config/crypto";
import { db } from "@/backend/data/database";


/** Troca a senha de um usuário do painel. Sempre exige a senha atual. */
export const POST = rota(async (req) => {
  const d = await corpo(req, z.object({ email: z.string().email(), senhaAtual: z.string().min(1), novaSenha: z.string().min(8).max(200) }));
  const u = await db.usuario.findUnique({ where: { email: d.email.toLowerCase() } });
  if (!u || !(await conferirSenha(d.senhaAtual, u.senhaHash))) throw new ErroApi(403, "senha_errada", "E-mail ou senha atual não conferem.");
  await db.usuario.update({ where: { id: u.id }, data: { senhaHash: await hashSenha(d.novaSenha), versaoSessao: { increment: 1 } } });
  return ok({ trocada: true });
}, { apenasPainel: true });
