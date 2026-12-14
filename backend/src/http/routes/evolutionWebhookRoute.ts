import { integracao } from "@/backend/config/app";
import { receberMensagem } from "@/backend/application/conversation";
import { marcaValida } from "@/backend/application/webhooks";
import { atualizarQrEvolution } from "@/backend/integrations/whatsApp";
import { fetchIntegracao } from "@/backend/http/endpointFetch";
import { lerJsonLimitado } from "@/backend/http/body";


type Msg = { key?: { remoteJid?: string; remoteJidAlt?: string; fromMe?: boolean; id?: string }; message?: { conversation?: string; extendedTextMessage?: { text?: string }; imageMessage?: { caption?: string }; audioMessage?: { mimetype?: string }; base64?: string }; messageTimestamp?: number | string; pushName?: string };

/** Base64 do áudio: vem no webhook (se "Webhook base64" estiver ligado) ou é pedido à Evolution. */
function buscarAudio(m: Msg) {
  return async () => {
    if (m.message?.base64) return Buffer.from(m.message.base64, "base64");
    const v = await integracao("whatsapp", "evolution");
    if (!v) throw new Error("Evolution sem configuração");
    const r = await fetchIntegracao(`${String(v.url).replace(/\/+$/, "")}/chat/getBase64FromMediaMessage/${encodeURIComponent(String(v.instancia))}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: String(v.apiKey) },
      body: JSON.stringify({ message: { key: { id: m.key?.id } }, convertToMp4: false }),
      signal: AbortSignal.timeout(30_000),
    }, true);
    const d = (await r.json().catch(() => ({}))) as { base64?: string };
    if (!r.ok || !d.base64) throw new Error(`Evolution não devolveu o áudio (${r.status})`);
    return Buffer.from(d.base64, "base64");
  };
}

export async function POST(req: Request) {
  if (!(await marcaValida("evolution", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const corpo = await lerJsonLimitado<{ event?: string; data?: (Msg & { qrcode?: { base64?: string }; base64?: string }) | (Msg & { qrcode?: { base64?: string }; base64?: string })[] }>(req, 25 * 1024 * 1024);
  if (!corpo.ok) return Response.json({ ok: false }, { status: corpo.status });
  const e = corpo.valor;
  if (/qrcode[._]updated/i.test(e.event ?? "")) {
    const v = await integracao("whatsapp", "evolution");
    const dados = Array.isArray(e.data) ? e.data[0] : e.data;
    const qr = dados?.qrcode?.base64 ?? dados?.base64;
    if (v && qr) atualizarQrEvolution(String(v.url || ""), String(v.instancia || ""), qr);
    return Response.json({ ok: true });
  }
  if (!/messages[._]upsert/i.test(e.event ?? "")) return Response.json({ ok: true });
  for (const m of Array.isArray(e.data) ? e.data : e.data ? [e.data] : []) {
    const jid = m.key?.remoteJid ?? "";
    if (!m.key?.id || !jid || jid.endsWith("@g.us") || jid.includes("broadcast")) continue;
    const texto = m.message?.conversation ?? m.message?.extendedTextMessage?.text ?? m.message?.imageMessage?.caption ?? (m.message?.audioMessage ? "[áudio]" : null);
    if (!texto) continue;
    const alt = m.key.remoteJidAlt?.endsWith("@s.whatsapp.net") ? m.key.remoteJidAlt : jid.endsWith("@s.whatsapp.net") ? jid : null;
    await receberMensagem({ id: m.key.id, destino: jid, telefone: alt ? alt.split("@")[0] : null, deMim: !!m.key.fromMe, texto, em: new Date(Number(m.messageTimestamp ?? 0) * 1000 || Date.now()), nome: m.pushName ?? null, audio: m.message?.audioMessage ? { buscar: buscarAudio(m), mime: m.message.audioMessage.mimetype ?? "audio/ogg" } : null });
  }
  return Response.json({ ok: true });
}
