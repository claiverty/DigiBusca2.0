import { assinaturaStripeValida, conferirPagamento } from "@/backend/integrations/checkout";
import { integracao } from "@/backend/config/app";
import { db } from "@/backend/data/database";
import { lerTextoLimitado } from "@/backend/http/body";


export async function POST(req: Request) {
  const bruto = await lerTextoLimitado(req, 1024 * 1024);
  if (bruto === null) return Response.json({ ok: false }, { status: 413 });
  const v = await integracao("checkout", "stripe");
  if (!v) return Response.json({ ok: false }, { status: 404 });
  if (!v.webhookSecret) return Response.json({ ok: false, erro: "assinatura_nao_configurada" }, { status: 503 });
  if (!assinaturaStripeValida(String(v.webhookSecret), req.headers.get("stripe-signature"), bruto)) {
    return Response.json({ ok: false, erro: "assinatura" }, { status: 400 });
  }
  let e: { type?: string; data?: { object?: { client_reference_id?: string; metadata?: { token?: string } } } };
  try {
    e = JSON.parse(bruto || "{}") as typeof e;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  if (e.type !== "checkout.session.completed" && e.type !== "checkout.session.async_payment_succeeded") return Response.json({ ok: true });
  const token = e.data?.object?.client_reference_id ?? e.data?.object?.metadata?.token;
  const c = token ? await db.cobranca.findUnique({ where: { token } }) : null;
  // Mesmo com assinatura válida, confirma perguntando à Stripe.
  if (c) await conferirPagamento(c.id);
  return Response.json({ ok: true });
}
