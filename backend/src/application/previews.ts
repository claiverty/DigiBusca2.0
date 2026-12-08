
import { aleatorio } from "@/backend/config/crypto";
import { configGeral, enderecoPublico } from "@/backend/config/app";
import { db } from "@/backend/data/database";
import { aplicarTrocas, normalizarIconesModelo, preencher, valoresDoNegocio, type Troca } from "@/backend/application/previewModels";
import { registrarEvento, type Autor } from "@/backend/application/businesses";

const slugDe = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "previa";

export async function gerarPrevia(negocioId: string, modeloId: string, valores: Record<string, string>, autor: Autor) {
  const [n, m, geral] = await Promise.all([
    db.negocio.findUnique({ where: { id: negocioId }, select: { id: true, nome: true } }),
    db.modelo.findUnique({ where: { id: modeloId }, select: { id: true, nome: true } }),
    configGeral(),
  ]);
  if (!n) throw new Error("Negócio não encontrado.");
  if (!m) throw new Error("Modelo não encontrado.");
  // O slug é a credencial que permite abrir uma prévia pública. Use entropia
  // suficiente para impedir enumeração por nome de empresa.
  const slug = `${slugDe(n.nome)}-${aleatorio(24)}`;
  const previa = await db.previa.create({
    data: {
      slug,
      modeloId: m.id,
      negocioId: n.id,
      valores: JSON.stringify(valores ?? {}),
      expiraEm: new Date(Date.now() + Math.max(1, geral.validadePreviaDias) * 86_400_000),
    },
  });
  await registrarEvento({ negocioId: n.id, ...autor, tipo: "PREVIA_GERADA", texto: `Prévia gerada com o modelo "${m.nome}"` });
  return previa;
}

export async function linkDaPrevia(slug: string, req?: Request) {
  return `${await enderecoPublico(req)}/p/${slug}`;
}

/** HTML final da prévia (null se não existe; "expirada" depois do prazo). */
export async function renderizarPrevia(slug: string, contarVisita = false): Promise<string | null | "expirada"> {
  const p = await db.previa.findUnique({ where: { slug }, include: { modelo: true, negocio: true } });
  if (!p || p.status === "DESCARTADA" || !p.modelo || !p.negocio) return null;
  if (p.expiraEm < new Date()) return "expirada";
  if (contarVisita) await db.previa.update({ where: { id: p.id }, data: { visitas: { increment: 1 }, vistaEm: new Date() } }).catch(() => null);
  let extra: Record<string, string> = {};
  try {
    extra = JSON.parse(p.valores);
  } catch {
    /* valores inválidos: só os do negócio */
  }
  let trocas: Troca[] = [];
  try {
    trocas = JSON.parse(p.modelo.trocas);
  } catch {
    /* sem trocas */
  }
  const base = valoresDoNegocio(p.negocio);
  const valores = { ...base, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== "")) };
  return preencher(aplicarTrocas(normalizarIconesModelo(p.modelo.html), trocas), valores);
}
