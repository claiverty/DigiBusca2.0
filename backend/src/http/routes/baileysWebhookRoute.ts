import { integracao } from "@/backend/config/app";
import { receberMensagem } from "@/backend/application/conversation";
import { iguais } from "@/backend/config/crypto";
import { lerJsonLimitado } from "@/backend/http/body";


/** O serviço servicos/whatsapp avisa cada mensagem (cabeçalho x-whatsapp-token). */
export async function POST(req: Request) {
  const v = await integracao("whatsapp", "baileys");
  const token = String(v?.token ?? process.env.WHATSAPP_TOKEN ?? "");
  if (!token || !iguais(req.headers.get("x-whatsapp-token") ?? "", token)) return Response.json({ ok: false }, { status: 401 });
  const corpo = await lerJsonLimitado<{ id: string; jid: string; telefone: string | null; deMim: boolean; texto: string; em: string; nome?: string | null; audio?: { base64: string; mimetype?: string } | null }>(req, 25 * 1024 * 1024);
  if (!corpo.ok) return Response.json({ ok: false }, { status: corpo.status });
  const m = corpo.valor;
  if (!m?.id || !m.jid || typeof m.texto !== "string") return Response.json({ ok: false }, { status: 400 });
  const r = await receberMensagem({ id: m.id, destino: m.jid, telefone: m.telefone, deMim: !!m.deMim, texto: m.texto, em: new Date(m.em), nome: m.nome ?? null, audio: m.audio?.base64 ? { base64: m.audio.base64, mime: m.audio.mimetype ?? "audio/ogg" } : null });
  return Response.json({ ok: true, resultado: r });
}
