import { conferirPagamento } from "@/backend/integrations/checkout";
import { marcaValida } from "@/backend/application/webhooks";
import { db } from "@/backend/data/database";
import { lerJsonLimitado } from "@/backend/http/body";

type AvisoInfinitePay = {
  event?: string;
  invoice_slug?: string;
  transaction_nsu?: string;
  order_nsu?: string;
};

/** A InfinitePay não assina webhooks; cada aviso é conferido na API oficial. */
export async function POST(req: Request) {
  const url = new URL(req.url);
  if (!(await marcaValida("infinitepay", url.searchParams.get("t")))) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const resultado = await lerJsonLimitado<AvisoInfinitePay>(req, 1024 * 1024);
  if (!resultado.ok) return Response.json({ ok: false }, { status: resultado.status });
  const aviso = resultado.valor;
  if (aviso.event && aviso.event !== "paid") return Response.json({ ok: true, ignorado: true });

  const token = typeof aviso.order_nsu === "string" ? aviso.order_nsu : "";
  const transactionNsu = typeof aviso.transaction_nsu === "string" ? aviso.transaction_nsu : "";
  const slug = typeof aviso.invoice_slug === "string" ? aviso.invoice_slug : "";
  if (!token || !transactionNsu || !slug || token.length > 200 || transactionNsu.length > 200 || slug.length > 200) {
    return Response.json({ ok: false, erro: "dados_invalidos" }, { status: 400 });
  }

  const c = await db.cobranca.findFirst({ where: { token, provedor: "infinitepay" } });
  if (!c || c.status === "CANCELADA") return Response.json({ ok: true, ignorado: true });
  if (c.status === "PAGA") return Response.json({ ok: true, confirmado: true });

  try {
    const pago = await conferirPagamento(c.id, {
      infinitePay: { transactionNsu, slug },
      estrito: true,
    });
    // A API pode ainda não refletir o aviso. Um 503 pede à InfinitePay que tente de novo.
    if (!pago) return Response.json({ ok: false, erro: "pagamento_ainda_nao_confirmado" }, { status: 503 });
    return Response.json({ ok: true, confirmado: true });
  } catch {
    return Response.json({ ok: false, erro: "falha_ao_confirmar_pagamento" }, { status: 503 });
  }
}
