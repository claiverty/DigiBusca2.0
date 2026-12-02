import { ErroApi, ok, rota } from "@/backend/http/api";
import { GRUPOS, provedor as achar, type GrupoId } from "@/backend/domain/connections";
import { db } from "@/backend/data/firestore";
import { testarIntegracao } from "@/backend/application/connectionTests";


export const POST = rota<{ grupo: string; provedor: string }>(async (_, __, { grupo, provedor }) => {
  if (!GRUPOS.some((x) => x.id === grupo) || !achar(grupo as GrupoId, provedor)) throw new ErroApi(404, "nao_encontrado", "Grupo ou provedor desconhecido.");
  const u = await db.usuario.findFirst({ orderBy: { criadoEm: "asc" }, select: { email: true } });
  const r = await testarIntegracao(grupo as GrupoId, provedor, u?.email ?? "");
  return ok({ funcionou: r.ok, mensagem: r.mensagem });
});
