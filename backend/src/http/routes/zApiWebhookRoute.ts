import { receberMensagem } from "@/backend/application/conversation";
import { marcaValida } from "@/backend/application/webhooks";
import { lerJsonLimitado } from "@/backend/http/body";
import { baixarAudioPublico } from "@/backend/http/safeMedia";


/** Webhook "ao receber" da Z-API. */
export async function POST(req: Request) {
  if (!(await marcaValida("zapi", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const corpo = await lerJsonLimitado<{ messageId?: string; phone?: string; fromMe?: boolean; isGroup?: boolean; text?: { message?: string }; image?: { caption?: string }; audio?: { audioUrl?: string; mimeType?: string }; momment?: number; senderName?: string; chatName?: string }>(req, 1024 * 1024);
  if (!corpo.ok) return Response.json({ ok: false }, { status: corpo.status });
  const m = corpo.valor;
  if (!m.messageId || !m.phone || m.isGroup) return Response.json({ ok: true });
  const texto = m.text?.message ?? m.image?.caption ?? (m.audio ? "[áudio]" : null);
  if (!texto) return Response.json({ ok: true });
  await receberMensagem({ id: m.messageId, destino: m.phone, telefone: m.phone, deMim: !!m.fromMe, texto,
    em: new Date(m.momment ?? Date.now()),
    nome: m.senderName ?? m.chatName ?? null,
    audio: m.audio?.audioUrl
      ? {
          mime: m.audio.mimeType ?? "audio/ogg",
          buscar: () => baixarAudioPublico(m.audio!.audioUrl!),
        }
      : null,
  });
  return Response.json({ ok: true });
}
