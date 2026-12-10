import { conferirPagamento } from "@/backend/integrations/checkout";
import { integracao } from "@/backend/config/app";
import { iguais } from "@/backend/config/crypto";
import { db } from "@/backend/data/database";
import { lerJsonLimitado } from "@/backend/http/body";


export async function POST(req: Request) {
  const v = await integracao("checkout", "asaas");
  if (!v) return Response.json({ ok: false }, { status: 404 });
  if (!v.webhookToken) return Response.json({ ok: false, erro: "assinatura_nao_configurada" }, { status: 503 });
  if (!iguais(req.headers.get("asaas-access-token") ?? "", String(v.webhookToken))) return Response.json({ ok: false }, { status: 401 });
  const corpo = await lerJsonLimitado<{ event?: string; payment?: { paymentLink?: string | null; externalReference?: string | null } }>(req, 1024 * 1024);
  if (!corpo.ok) return Response.json({ ok: false }, { status: corpo.status });
  const e = corpo.valor;
  if (!["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"].includes(e.event ?? "")) return Response.json({ ok: true });
  const ref = e.payment?.paymentLink;
  const c = ref ? await db.cobranca.findFirst({ where: { provedor: "asaas", externoId: ref } }) : e.payment?.externalReference ? await db.cobranca.findUnique({ where: { token: e.payment.externalReference } }) : null;
  if (c) await conferirPagamento(c.id);
  return Response.json({ ok: true });
}
