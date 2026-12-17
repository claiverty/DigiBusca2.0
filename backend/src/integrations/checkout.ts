
import { createHmac } from "node:crypto";

import { pixCopiaCola } from "@/backend/integrations/pix";
import { ativo, configGeral, enderecoPublico, integracao, type Valores } from "@/backend/config/app";
import { fetchIntegracao } from "@/backend/http/endpointFetch";
import { aleatorio, iguais } from "@/backend/config/crypto";
import { db } from "@/backend/data/database";
import { EmailIndisponivel, enviarEmail, enviarEmailAdmin } from "@/backend/integrations/email";
import { moverEtapa, registrarEvento } from "@/backend/application/businesses";
import { marcaWebhook } from "@/backend/application/webhooks";
import { brl } from "@/backend/domain/stages";

/**
 * Cobranças: um link /pagar/{token} que abre o pagamento no provedor ligado.
 * Cada provedor sabe criar o pagamento e conferir se foi pago; o webhook
 * só acelera — a página /pagar também confere sozinha quando é aberta.
 */

export type NovaCobranca = {
  titulo: string;
  valor: number; // centavos
  descricao?: string | null;
  email?: string | null;
  nomeCliente?: string | null;
  negocioId?: string | null;
  validadeDias?: number;
  parcelasSemJuros?: number;
  pedirEnderecoEntrega?: boolean;
  agenteNome?: string | null;
};

type Criado = { externoId: string | null; urlPagamento: string | null; pixCopiaCola: string | null };

export type ResultadoEnvioCobranca = "enviado" | "nao_configurado" | "falhou" | "sem_destinatario";

async function fetchCheckout(url: string, init?: RequestInit): Promise<Response> {
  return fetchIntegracao(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(15_000) });
}

async function json<T>(r: Response, quem: string): Promise<T> {
  const t = await r.text();
  if (!r.ok) throw new Error(`${quem} respondeu ${r.status}: ${t.slice(0, 300)}`);
  return JSON.parse(t) as T;
}

// ------------------------------------------------------------ Mercado Pago

async function criarMercadoPago(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetchCheckout("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { authorization: `Bearer ${v.accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      items: [{ id: token, title: c.titulo.slice(0, 250), description: c.descricao ?? undefined, quantity: 1, unit_price: c.valor / 100, currency_id: "BRL" }],
      external_reference: token,
      notification_url: base.startsWith("https://") ? `${base}/api/webhooks/mercadopago` : undefined,
      back_urls: { success: `${base}/pagar/${token}`, pending: `${base}/pagar/${token}`, failure: `${base}/pagar/${token}` },
      auto_return: base.startsWith("https://") ? "approved" : undefined,
      payer: c.email ? { email: c.email } : undefined,
      statement_descriptor: undefined,
    }),
  });
  const p = await json<{ id: string; init_point: string }>(r, "Mercado Pago");
  return { externoId: p.id, urlPagamento: p.init_point, pixCopiaCola: null };
}

/** Pix na própria página (QR na hora). */
export async function pixMercadoPago(cobrancaId: string, email: string) {
  const c = await db.cobranca.findUniqueOrThrow({ where: { id: cobrancaId } });
  const v = await integracao("checkout", "mercadopago");
  if (!v) throw new Error("Mercado Pago não configurado.");
  const base = await enderecoPublico();
  const r = await fetchCheckout("https://api.mercadopago.com/v1/payments", {
    method: "POST",
    headers: { authorization: `Bearer ${v.accessToken}`, "content-type": "application/json", "x-idempotency-key": `${c.token}-pix-${email}` },
    body: JSON.stringify({
      transaction_amount: c.valor / 100,
      description: c.titulo.slice(0, 250),
      payment_method_id: "pix",
      payer: { email },
      external_reference: c.token,
      notification_url: base.startsWith("https://") ? `${base}/api/webhooks/mercadopago` : undefined,
    }),
  });
  const p = await json<{ id: number; point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } } }>(r, "Mercado Pago");
  const qr = p.point_of_interaction?.transaction_data?.qr_code ?? null;
  await db.cobranca.updateMany({ where: { id: c.id, status: { notIn: ["PAGA", "CANCELADA"] } }, data: { pixCopiaCola: qr, email: c.email ?? email, status: "PENDENTE" } });
  return { copiaCola: qr, imagem: p.point_of_interaction?.transaction_data?.qr_code_base64 ?? null, pagamentoId: String(p.id) };
}

async function conferirMercadoPago(v: Valores, token: string, pagamentoId?: string): Promise<boolean> {
  const h = { authorization: `Bearer ${v.accessToken}` };
  if (pagamentoId) {
    const r = await fetchCheckout(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(pagamentoId)}`, { headers: h });
    if (!r.ok) return false;
    const p = (await r.json()) as { status?: string; external_reference?: string };
    return p.status === "approved" && p.external_reference === token;
  }
  const r = await fetchCheckout(`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(token)}&status=approved`, { headers: h });
  if (!r.ok) return false;
  const d = (await r.json()) as { results?: unknown[] };
  return (d.results?.length ?? 0) > 0;
}

/** Assinatura do webhook do Mercado Pago (x-signature: ts=..,v1=..). */
export function assinaturaMercadoPagoValida(segredo: string, cabecalho: string | null, requestId: string | null, dataId: string | null) {
  if (!cabecalho) return false;
  const partes: Record<string, string> = {};
  for (const item of cabecalho.split(",")) {
    const i = item.indexOf("=");
    if (i > 0) partes[item.slice(0, i).trim()] = item.slice(i + 1).trim();
  }
  if (!partes.ts || !partes.v1) return false;
  const tsBruto = Number(partes.ts);
  if (!Number.isFinite(tsBruto)) return false;
  const tsSeg = tsBruto > 1e12 ? tsBruto / 1000 : tsBruto;
  if (Math.abs(Date.now() / 1000 - tsSeg) > 600) return false;
  const manifesto = `${dataId ? `id:${dataId.toLowerCase()};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${partes.ts};`;
  return iguais(createHmac("sha256", segredo).update(manifesto).digest("hex"), partes.v1);
}

// ------------------------------------------------------------ Stripe

const formulario = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString();

async function criarStripe(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetchCheckout("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${v.secretKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: formulario({
      mode: "payment",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": String(v.moeda || "brl").toLowerCase(),
      "line_items[0][price_data][unit_amount]": c.valor,
      "line_items[0][price_data][product_data][name]": c.titulo.slice(0, 250),
      "line_items[0][price_data][product_data][description]": c.descricao ?? undefined,
      client_reference_id: token,
      customer_email: c.email ?? undefined,
      success_url: `${base}/pagar/${token}?pronto=1`,
      cancel_url: `${base}/pagar/${token}`,
      "metadata[token]": token,
    }),
  });
  const s = await json<{ id: string; url: string }>(r, "Stripe");
  return { externoId: s.id, urlPagamento: s.url, pixCopiaCola: null };
}

async function conferirStripe(v: Valores, sessaoId: string | null): Promise<boolean> {
  if (!sessaoId) return false;
  const r = await fetchCheckout(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessaoId)}`, { headers: { authorization: `Bearer ${v.secretKey}` } });
  if (!r.ok) return false;
  return ((await r.json()) as { payment_status?: string }).payment_status === "paid";
}

export function assinaturaStripeValida(segredo: string, cabecalho: string | null, corpo: string) {
  if (!cabecalho) return false;
  const partes = cabecalho.split(",").map((p) => p.split("=") as [string, string]);
  const t = partes.find(([k]) => k === "t")?.[1];
  const v1s = partes.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !v1s.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const esperado = createHmac("sha256", segredo).update(`${t}.${corpo}`).digest("hex");
  return v1s.some((v) => iguais(v, esperado));
}

// ------------------------------------------------------------ Asaas

const baseAsaas = (v: Valores) => (v.sandbox === true ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");

async function criarAsaas(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetchCheckout(`${baseAsaas(v)}/paymentLinks`, {
    method: "POST",
    headers: { access_token: String(v.apiKey), "content-type": "application/json", "user-agent": "DigiBusca" },
    body: JSON.stringify({
      name: c.titulo.slice(0, 250),
      description: c.descricao ?? undefined,
      value: c.valor / 100,
      billingType: "UNDEFINED",
      chargeType: "DETACHED",
      dueDateLimitDays: 5,
      externalReference: token,
      callback: base.startsWith("https://") ? { successUrl: `${base}/pagar/${token}`, autoRedirect: true } : undefined,
    }),
  });
  const l = await json<{ id: string; url: string }>(r, "Asaas");
  return { externoId: l.id, urlPagamento: l.url, pixCopiaCola: null };
}

async function conferirAsaas(v: Valores, linkId: string | null): Promise<boolean> {
  if (!linkId) return false;
  const r = await fetchCheckout(`${baseAsaas(v)}/payments?paymentLink=${encodeURIComponent(linkId)}&limit=10`, { headers: { access_token: String(v.apiKey), "user-agent": "DigiBusca" } });
  if (!r.ok) return false;
  const d = (await r.json()) as { data?: { status?: string }[] };
  return (d.data ?? []).some((p) => ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(p.status ?? ""));
}

// ------------------------------------------------------------ InfinitePay

async function criarInfinitePay(v: Valores, c: NovaCobranca, token: string, base: string, expiraEm: Date): Promise<Criado> {
  const handle = String(v.handle ?? "").replace(/^\$/, "").trim();
  const apiKey = String(v.apiKey ?? "").trim();
  if (!handle || !apiKey) throw new Error("InfinitePay não está configurada. Confira a InfiniteTag e a API Key.");

  const webhook = base.startsWith("https://")
    ? `${base}/api/webhooks/infinitepay?t=${await marcaWebhook("infinitepay")}`
    : undefined;
  const r = await fetchCheckout("https://api.checkout.infinitepay.io/links", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({
      handle,
      items: [{ description: (c.descricao?.trim() ? `${c.titulo} — ${c.descricao.trim()}` : c.titulo).slice(0, 250), price: c.valor, quantity: 1 }],
      order_nsu: token,
      redirect_url: base.startsWith("https://") ? `${base}/pagar/${token}` : undefined,
      webhook: webhook ? { url: webhook, events: ["paid"] } : undefined,
      options: {
        single_payment: true,
        valid_until: expiraEm.toISOString(),
        assured_installments: c.parcelasSemJuros ?? 0,
        require_delivery_address: c.pedirEnderecoEntrega ?? false,
      },
      customer: c.nomeCliente || c.email ? {
        ...(c.nomeCliente ? { name: c.nomeCliente.slice(0, 120) } : {}),
        ...(c.email ? { email: c.email } : {}),
      } : undefined,
    }),
  });
  const resposta = await json<{ url?: string }>(r, "InfinitePay");
  if (!resposta.url) throw new Error("A InfinitePay não retornou o link de pagamento.");
  let destino: URL;
  try {
    destino = new URL(resposta.url);
  } catch {
    throw new Error("A InfinitePay retornou um link de pagamento inválido.");
  }
  const hostsCheckout = new Set(["checkout.infinitepay.com.br", "checkout.infinitepay.io"]);
  if (destino.protocol !== "https:" || !hostsCheckout.has(destino.hostname.toLowerCase())) {
    throw new Error("A InfinitePay retornou um endereço de checkout inesperado.");
  }
  return { externoId: null, urlPagamento: destino.toString(), pixCopiaCola: null };
}

async function conferirInfinitePay(
  v: Valores,
  token: string,
  valorCentavos: number,
  pista?: { transactionNsu: string; slug: string },
): Promise<boolean> {
  // A InfinitePay exige transaction_nsu e slug; order_nsu sozinho não identifica um pagamento.
  if (!pista?.transactionNsu || !pista.slug) return false;
  const handle = String(v.handle ?? "").replace(/^\$/, "").trim();
  const apiKey = String(v.apiKey ?? "").trim();
  if (!handle || !apiKey) throw new Error("InfinitePay não está configurada.");
  const r = await fetchCheckout("https://api.checkout.infinitepay.io/payment_check", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ handle, order_nsu: token, transaction_nsu: pista.transactionNsu, slug: pista.slug }),
  });
  const d = await json<{ success?: boolean; paid?: boolean; amount?: number }>(r, "InfinitePay");
  return d.success === true && d.paid === true && Number(d.amount) === valorCentavos;
}

// ------------------------------------------------------------ comum

function escaparHtml(texto: string) {
  return texto.replace(/[&<>"']/g, (caractere) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[caractere]!);
}

type DadosEmailCobranca = Pick<NovaCobranca, "titulo" | "descricao" | "valor" | "nomeCliente"> & { expiraEm: Date };

function dataDaCobranca(data: Date) {
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
}

async function enviarLinkPorEmail(c: DadosEmailCobranca, email: string, link: string) {
  const marca = (await configGeral()).nomeSistema;
  const nome = c.nomeCliente?.trim();
  const cumprimento = nome ? `Olá, ${nome}!` : "Olá!";
  const cumprimentoHtml = nome ? `Olá, ${escaparHtml(nome)}!` : "Olá!";
  const marcaHtml = escaparHtml(marca);
  const tituloHtml = escaparHtml(c.titulo);
  const descricaoHtml = c.descricao?.trim() ? `<p style="margin:8px 0 0;color:#666;font-size:13px">${escaparHtml(c.descricao.trim())}</p>` : "";
  const destinoHtml = escaparHtml(link);
  const valor = brl(c.valor);
  const validade = dataDaCobranca(c.expiraEm);
  const tituloAssunto = c.titulo.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 100);
  const textoPlano = [
    cumprimento,
    "Use o link abaixo para pagar:",
    `Referente a: ${c.titulo}`,
    c.descricao?.trim() ? `Detalhes: ${c.descricao.trim()}` : "",
    `Valor: ${valor}`,
    `Válido até: ${validade}`,
    `Pagar: ${link}`,
    "Confira o valor antes de pagar.",
    "Não reconhece? Fale com quem enviou.",
  ].filter(Boolean).join("\n\n");
  await enviarEmail(
    email,
    `Pagamento: ${tituloAssunto || "link"}`,
    `<div style="border:1px solid #e5e5e5;border-radius:14px;padding:24px;background:#fff">
      <p style="margin:0 0 8px;color:#666;font-size:11px;font-weight:700;letter-spacing:1.4px">${marcaHtml}</p>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#111">Link para pagar</h1>
      <p style="margin:0 0 18px">${cumprimentoHtml} Use o botão abaixo:</p>
      <div style="border:1px solid #e5e5e5;border-radius:10px;padding:16px;margin-bottom:18px">
        <p style="margin:0;color:#666;font-size:12px">Referente a</p>
        <p style="margin:3px 0 12px;font-weight:600">${tituloHtml}</p>
        ${descricaoHtml}
        <p style="margin:14px 0 0;color:#666;font-size:12px">Valor</p>
        <p style="margin:2px 0 0;font-size:22px;font-weight:700">${valor}</p>
      </div>
      <p style="margin:0 0 16px;color:#555;font-size:13px">Válido até ${validade}. Confira o valor antes de pagar.</p>
      <p style="margin:0 0 16px"><a href="${destinoHtml}" style="display:inline-block;background:#111;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:600">Pagar agora</a></p>
      <p style="margin:0;color:#666;font-size:12px">Ou copie o link:<br><a href="${destinoHtml}" style="color:#111;word-break:break-all">${destinoHtml}</a></p>
    </div>
    <p style="margin:16px 0 0;color:#777;font-size:12px">Não reconhece? Fale com quem enviou.</p>`,
    textoPlano,
    marca,
  );
}

export async function enviarLinkCobrancaPorEmail(cobrancaId: string, emailInformado?: string | null) {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId } });
  if (!c) throw new Error("Cobrança não encontrada.");
  if (c.status === "PAGA" || c.status === "CANCELADA" || c.expiraEm < new Date()) throw new Error("Este link não aceita mais pagamento.");
  const email = emailInformado?.trim().toLowerCase() || c.email;
  if (!email) throw new Error("Informe o e-mail do cliente.");
  const base = await enderecoPublico();
  const link = `${base}/pagar/${c.token}`;
  if (email !== c.email) await db.cobranca.update({ where: { id: c.id }, data: { email } });
  await enviarLinkPorEmail(c, email, link);
  return { email, link };
}

export async function criarCobranca(c: NovaCobranca, req?: Request) {
  const a = await ativo("checkout");
  if (!a) throw new Error("Nenhum checkout ligado. Escolha um em Conexões → Checkout.");
  if (!Number.isInteger(c.valor) || c.valor < 100) throw new Error("Valor mínimo: R$ 1,00 (em centavos: 100).");
  const parcelasSemJuros = c.parcelasSemJuros ?? 0;
  const pedirEnderecoEntrega = c.pedirEnderecoEntrega ?? false;
  if (!Number.isInteger(parcelasSemJuros) || parcelasSemJuros < 0 || parcelasSemJuros > 12) throw new Error("Informe um número de parcelas entre 0 e 12.");
  if (a.id !== "infinitepay" && (parcelasSemJuros > 0 || pedirEnderecoEntrega)) throw new Error("As opções de parcelamento e endereço estão disponíveis apenas na InfinitePay.");
  const pedido = { ...c, parcelasSemJuros, pedirEnderecoEntrega, email: c.email?.trim().toLowerCase() || null };
  const token = aleatorio(12).replace(/[^A-Za-z0-9]/g, "").slice(0, 14) + aleatorio(3).replace(/[^A-Za-z0-9]/g, "");
  const base = await enderecoPublico(req);
  const expiraEm = new Date(Date.now() + (pedido.validadeDias ?? 7) * 86_400_000);
  let criado: Criado;
  if (a.id === "mercadopago") criado = await criarMercadoPago(a.valores, pedido, token, base);
  else if (a.id === "stripe") criado = await criarStripe(a.valores, pedido, token, base);
  else if (a.id === "asaas") criado = await criarAsaas(a.valores, pedido, token, base);
  else if (a.id === "infinitepay") criado = await criarInfinitePay(a.valores, pedido, token, base, expiraEm);
  else if (a.id === "pix_manual")
    criado = { externoId: null, urlPagamento: null, pixCopiaCola: pixCopiaCola({ chave: String(a.valores.chave), nome: String(a.valores.nome), cidade: String(a.valores.cidade), valorCentavos: pedido.valor, txid: token }) };
  else throw new Error("Checkout desconhecido.");

  const cobranca = await db.cobranca.create({
    data: {
      token,
      titulo: pedido.titulo.slice(0, 200),
      descricao: pedido.descricao ?? null,
      valor: pedido.valor,
      email: pedido.email,
      nomeCliente: pedido.nomeCliente ?? null,
      provedor: a.id,
      negocioId: pedido.negocioId ?? null,
      agenteNome: pedido.agenteNome ?? null,
      parcelasSemJuros: pedido.parcelasSemJuros,
      pedirEnderecoEntrega: pedido.pedirEnderecoEntrega,
      expiraEm,
      ...criado,
    },
  });
  if (pedido.negocioId) {
    await registrarEvento({ negocioId: pedido.negocioId, agente: pedido.agenteNome ? "AGENTE" : "CHECKOUT", agenteNome: pedido.agenteNome, tipo: "COBRANCA", texto: `Link de pagamento: ${pedido.titulo} (${brl(pedido.valor)})` });
  }
  const link = `${base}/pagar/${token}`;
  let emailEnvio: ResultadoEnvioCobranca = "sem_destinatario";
  if (pedido.email) {
    try {
      await enviarLinkPorEmail({ ...pedido, expiraEm }, pedido.email, link);
      emailEnvio = "enviado";
    } catch (erro) {
      emailEnvio = erro instanceof EmailIndisponivel ? "nao_configurado" : "falhou";
      console.error(`[cobranca] link criado, mas o e-mail não foi enviado (${emailEnvio}):`, erro instanceof Error ? erro.message : erro);
    }
  }
  return { ...cobranca, link, emailEnvio };
}

/** Pergunta ao provedor se já foi pago; se sim, confirma. */
export async function conferirPagamento(cobrancaId: string, pista?: { pagamentoId?: string; infinitePay?: { transactionNsu: string; slug: string }; estrito?: boolean }) {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId } });
  if (!c || c.status === "PAGA" || c.status === "CANCELADA") return c?.status === "PAGA";
  const v = await integracao("checkout", c.provedor);
  if (!v) return false;
  let pago = false;
  try {
    if (c.provedor === "mercadopago") pago = await conferirMercadoPago(v, c.token, pista?.pagamentoId);
    else if (c.provedor === "stripe") pago = await conferirStripe(v, c.externoId);
    else if (c.provedor === "asaas") pago = await conferirAsaas(v, c.externoId);
    else if (c.provedor === "infinitepay") pago = await conferirInfinitePay(v, c.token, c.valor, pista?.infinitePay);
  } catch (erro) {
    if (pista?.estrito) throw erro;
    pago = false;
  }
  if (pago) await confirmarPagamento(c.id, "provedor");
  return pago;
}

export async function confirmarPagamento(cobrancaId: string, como: "provedor" | "manual") {
  const r = await db.cobranca.updateMany({ where: { id: cobrancaId, status: { notIn: ["PAGA", "CANCELADA"] } }, data: { status: "PAGA", pagaEm: new Date() } });
  if (!r.count) return false;
  const c = await db.cobranca.findUniqueOrThrow({ where: { id: cobrancaId } });
  if (c.negocioId) {
    const novoValor = await db.$transaction(async (tx) => {
      const n = await tx.negocio.findUnique({ where: { id: c.negocioId! }, select: { valorFechado: true } });
      const total = (n?.valorFechado ?? 0) + c.valor;
      await tx.negocio.update({ where: { id: c.negocioId! }, data: { valorFechado: total } });
      return total;
    });
    await registrarEvento({ negocioId: c.negocioId, agente: "CHECKOUT", tipo: "PAGAMENTO", texto: `Pagou ${brl(c.valor)} (${c.titulo})${como === "manual" ? " · confirmado à mão" : ""}` });
    await moverEtapa(c.negocioId, "FECHADO", { agente: "CHECKOUT" }, { valorFechado: novoValor });
  }
  const tituloHtml = escaparHtml(c.titulo);
  const clienteHtml = c.nomeCliente ? ` por ${escaparHtml(c.nomeCliente)}` : "";
  const emailHtml = c.email ? ` (${escaparHtml(c.email)})` : "";
  await enviarEmailAdmin(`Pagamento recebido: ${brl(c.valor)}`, `<p><b>${tituloHtml}</b> foi pago${clienteHtml}${emailHtml}.</p>`).catch(() => null);
  return true;
}
