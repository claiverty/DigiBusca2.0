import { z } from "zod";

import type { Resultado } from "@/backend/application/result";
import { confirmarPagamento, criarCobranca, enviarLinkCobrancaPorEmail } from "@/backend/integrations/checkout";
import { salvarConversa } from "@/backend/config/app";
import { EnvioBloqueado, enviarMensagem } from "@/backend/application/conversation";
import { db } from "@/backend/data/database";
import { ehEtapa, ehMotivo } from "@/backend/domain/stages";
import { criarNegocio, moverEtapa, registrarEvento } from "@/backend/application/businesses";
import { gerarPrevia } from "@/backend/application/previews";
import { buscarPorNome, buscarPorTipo, type Lugar } from "@/backend/integrations/search";
import { exigirUsuario } from "@/backend/config/session";
import { normalizarNumero } from "@/backend/domain/phone";
import { whatsapp } from "@/backend/integrations/whatsApp";
import { RedirecionarPagina } from "@/backend/application/redirects";

const eu = async () => {
  const u = await exigirUsuario();
  return { agente: "VOCE", agenteNome: u.nome };
};
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const falha = (e: unknown): Resultado => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });
type MotivoParcialBusca = "fim_da_lista" | "lista_sem_novos" | "limite_tempo" | "sem_resultados";

// ------------------------------------------------------------ Busca no Google Maps

export type ResultadoBusca = {
  ok: boolean;
  mensagem?: string;
  lugares?: (Lugar & { jaTem: boolean })[];
  alvo?: number;
  candidatosVerificados?: number;
  motivoParcial?: MotivoParcialBusca;
} | null;

export async function buscarNoGoogleMaps(_: ResultadoBusca, f: FormData): Promise<ResultadoBusca> {
  await exigirUsuario();
  const modo = texto(f, "modo");
  const cidade = texto(f, "cidade");
  const termo = texto(f, "termo");
  if (termo.length < 2 || cidade.length < 2) return { ok: false, mensagem: "Diga o que buscar e a cidade." };
  try {
    let lugares: Lugar[];
    let parcial = false;
    let candidatosVerificados: number | undefined;
    let motivoParcial: MotivoParcialBusca | undefined;
    const semSite = f.get("semSite") === "1";
    const limite = Math.min(20, Math.max(1, Number(texto(f, "limite")) || 5));
    if (modo === "nome") {
      const resultado = await buscarPorNome(termo, cidade);
      lugares = resultado.lugares;
      parcial = resultado.parcial;
      candidatosVerificados = resultado.candidatosVerificados;
      motivoParcial = resultado.motivoParcial;
    } else {
      const ja = await db.negocio.findMany({ where: { placeId: { not: null }, cidade }, select: { placeId: true }, take: 2_000, orderBy: { criadoEm: "desc" } });
      const resultado = await buscarPorTipo(termo, cidade, limite, ja.map((x) => x.placeId!), semSite);
      lugares = resultado.lugares;
      parcial = resultado.parcial;
      candidatosVerificados = resultado.candidatosVerificados;
      motivoParcial = resultado.motivoParcial;
    }
    if (semSite) lugares = lugares.filter((l) => !l.site).slice(0, limite);
    const ids = lugares.map((l) => l.placeId).filter(Boolean) as string[];
    const existentes = new Set(ids.length ? (await db.negocio.findMany({ where: { placeId: { in: ids } }, select: { placeId: true } })).map((x) => x.placeId) : []);
    const motivo = motivoParcial === "fim_da_lista"
      ? "A lista de resultados terminou."
      : motivoParcial === "lista_sem_novos"
        ? "O Maps parou de carregar novos candidatos."
        : motivoParcial === "limite_tempo"
          ? "A Busca atingiu o limite de tempo."
          : motivoParcial === "sem_resultados"
            ? "O Maps não mostrou resultados para esse termo e cidade."
            : "A coleta foi interrompida antes de completar a meta.";
    const alvo = modo === "nome" ? 1 : limite;
    const mensagem = parcial
      ? `Encontrei ${lugares.length} de ${alvo} pedidos após verificar ${candidatosVerificados ?? 0} candidatos. ${motivo} Tente outro termo ou uma área maior.`
      : undefined;
    return {
      ok: true,
      mensagem: mensagem ?? (!lugares.length ? "Não apareceram resultados para esse termo e cidade. Tente um termo mais amplo." : undefined),
      alvo,
      candidatosVerificados,
      motivoParcial,
      lugares: lugares.map((l) => ({ ...l, jaTem: !!l.placeId && existentes.has(l.placeId) })),
    };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

export async function adicionarLugar(lugar: Lugar, cidade: string): Promise<Resultado> {
  await exigirUsuario();
  const u = await eu();
  const r = await criarNegocio(
    {
      nome: lugar.nome,
      telefone: lugar.telefone,
      whatsapp: normalizarNumero(lugar.telefone),
      cidade,
      categoria: lugar.categoria,
      endereco: lugar.endereco,
      site: lugar.site,
      nota: lugar.nota,
      avaliacoes: lugar.totalAvaliacoes,
      linkMaps: lugar.linkMaps,
      placeId: lugar.placeId,
      origem: "busca",
    },
    { agente: "BUSCA", agenteNome: u.agenteNome },
  );
  return { ok: true, mensagem: r.novo ? "Entrou na esteira." : "Já estava na esteira.", dados: { id: r.negocio.id } };
}

// ------------------------------------------------------------ Negócios

const esquemaNegocio = z.object({
  nome: z.string().trim().min(2, "Nome do negócio.").max(200),
  whatsapp: z.string().trim().max(30).optional(),
  cidade: z.string().trim().max(120).optional(),
  categoria: z.string().trim().max(120).optional(),
  endereco: z.string().trim().max(300).optional(),
  site: z.string().trim().max(300).optional(),
  instagram: z.string().trim().max(120).optional(),
  observacoes: z.string().trim().max(4000).optional(),
});

export async function novoNegocio(_: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const r = esquemaNegocio.safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const vazio = (s?: string) => s || null;
  const n = await criarNegocio({ ...r.data, whatsapp: vazio(r.data.whatsapp), cidade: vazio(r.data.cidade), categoria: vazio(r.data.categoria), endereco: vazio(r.data.endereco), site: vazio(r.data.site), instagram: vazio(r.data.instagram), observacoes: vazio(r.data.observacoes), origem: "manual" }, autor);
  return { ok: true, ir: `/negocios/${n.negocio.id}`, mensagem: n.novo ? undefined : "Esse negócio já existia." };
}

export async function editarNegocio(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const r = esquemaNegocio.safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const whatsappNovo = r.data.whatsapp ? normalizarNumero(r.data.whatsapp) : null;
  if (r.data.whatsapp && !whatsappNovo) return { ok: false, mensagem: "WhatsApp inválido. Use DDD + número (ou +código do país)." };
  const antes = await db.negocio.findUnique({ where: { id }, select: { whatsapp: true } });
  await db.negocio.update({
    where: { id },
    data: {
      nome: r.data.nome,
      whatsapp: whatsappNovo,
      ...(antes?.whatsapp !== whatsappNovo ? { whatsappJid: null, semWhatsapp: false } : {}),
      cidade: r.data.cidade || null,
      categoria: r.data.categoria || null,
      endereco: r.data.endereco || null,
      site: r.data.site || null,
      instagram: r.data.instagram || null,
      observacoes: r.data.observacoes || null,
    },
  });
  return { ok: true, mensagem: "Salvo." };
}

export async function mudarEtapa(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const etapa = texto(f, "etapa");
  if (!ehEtapa(etapa)) return { ok: false, mensagem: "Etapa inválida." };
  const motivo = texto(f, "motivo");
  const valor = texto(f, "valor");
  const centavos = valor ? Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100) : undefined;
  if (centavos !== undefined && !Number.isFinite(centavos)) return { ok: false, mensagem: "Valor inválido." };
  const mudou = await moverEtapa(id, etapa, autor, { valorFechado: etapa === "FECHADO" ? (centavos ?? null) : undefined, motivo: ehMotivo(motivo) ? motivo : null });
  return mudou ? { ok: true } : { ok: false, mensagem: "Não foi possível mover o negócio nesta etapa." };
}

/** Arrastar na esteira. */
export async function moverCartao(id: string, etapa: string) {
  const autor = await eu();
  if (!ehEtapa(etapa)) return;
  const mudou = await moverEtapa(id, etapa, autor, etapa === "DESCARTADO" ? { motivo: "outro" } : {});
  return mudou ? { ok: true } : { ok: false, mensagem: "Não foi possível mover o negócio nesta etapa." };
}

/** Aprova o contato e registra a entrada na fila no Postgres. */
export async function iniciarProspeccao(id: string) {
  const autor = await eu();
  try {
    const validado = await moverEtapa(id, "VALIDADO", autor);
    if (!validado) return { ok: false, mensagem: "Valide um lead encontrado, com WhatsApp e sem conversa iniciada." };
  } catch (e) {
    return falha(e);
  }
  return { ok: true, mensagem: "Lead validado e colocado na fila de prospecção." };
}

/** Libera uma tentativa sem confirmação depois que o operador conferiu o WhatsApp. */
export async function liberarProspeccao(id: string): Promise<Resultado> {
  await eu();
  const resultado = await db.$transaction(async (tx) => {
    const n = await tx.negocio.findUnique({ where: { id } });
    if (!n) return { ok: false, mensagem: "Negócio não encontrado." };
    if (!n.prospeccaoEmAndamento) return { ok: false, mensagem: "Não há tentativa pendente para liberar." };
    if (!n.prospeccaoEmAndamentoEm || Date.now() - n.prospeccaoEmAndamentoEm.getTime() < 5 * 60_000) {
      return { ok: false, mensagem: "Aguarde 5 minutos e confira o WhatsApp antes de liberar outra tentativa." };
    }
    if (!["ENCONTRADO", "VALIDADO"].includes(n.etapa) || n.contatadoEm || n.prospeccaoIniciadaEm) {
      return { ok: false, mensagem: "O negócio já avançou. Confira a conversa antes de enviar de novo." };
    }
    await tx.negocio.update({ where: { id }, data: { prospeccaoEmAndamento: false, prospeccaoEmAndamentoEm: null } });
    if (n.etapa === "VALIDADO") await moverEtapa(id, "ENCONTRADO", { agente: "VOCE" }, {}, tx);
    return { ok: true, mensagem: "Tentativa liberada." };
  });
  return resultado;
}

export async function anotar(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const t = texto(f, "texto");
  if (!t) return { ok: false, mensagem: "Escreva a nota." };
  await registrarEvento({ negocioId: id, ...autor, tipo: "NOTA", texto: t });
  return { ok: true };
}

export async function pausarConversa(id: string, pausar: boolean) {
  const autor = await eu();
  await db.negocio.update({ where: { id }, data: { conversaPausada: pausar } });
  await registrarEvento({ negocioId: id, ...autor, tipo: "NOTA", texto: pausar ? "Conversa parada à mão." : "Conversa liberada." });
}

export async function pausarConversaAvulsa(id: string, pausar: boolean) {
  await eu();
  const conversa = await db.conversaAvulsa.findUnique({ where: { id }, select: { id: true } });
  if (!conversa) throw new Error("Conversa não encontrada.");
  await db.conversaAvulsa.update({ where: { id }, data: { conversaPausada: pausar } });
}

/** Remove o bloqueio permanente só por ação consciente do operador. */
export async function autorizarNovoContato(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const autor = await eu();
  const alterado = await db.$transaction(async (tx) => {
    const n = await tx.negocio.findUnique({ where: { id }, select: { naoContatar: true } });
    if (!n?.naoContatar) return false;
    await tx.negocio.update({ where: { id }, data: { naoContatar: false, conversaPausada: false } });
    await registrarEvento({ negocioId: id, ...autor, tipo: "NOTA", texto: "Bloqueio de contato removido manualmente. Confirme novo consentimento antes de enviar mensagens." }, tx);
    return true;
  });
  return alterado
    ? { ok: true, mensagem: "Bloqueio removido. Confirme novo consentimento antes de enviar mensagens." }
    : { ok: false, mensagem: "Este contato não está bloqueado." };
}

export async function apagarNegocio(id: string) {
  await exigirUsuario();
  await db.negocio.delete({ where: { id } });
  throw new RedirecionarPagina("/esteira");
}

// ------------------------------------------------------------ Conversa

export async function enviarDoPainel(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const t = texto(f, "texto");
  if (!t) return { ok: false, mensagem: "Escreva a mensagem." };
  try {
    await enviarMensagem(id, t, autor, { manual: true, emAudio: f.get("audio") === "1" });
    return { ok: true, mensagem: f.get("audio") === "1" ? "Áudio enviado." : "Enviada." };
  } catch (e) {
    if (e instanceof EnvioBloqueado && e.motivo === "lista_negra") return { ok: false, mensagem: `${e.message} Reescreva a mensagem para continuar.` };
    return falha(e);
  }
}

export async function salvarTravas(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const n = (k: string, min: number, max: number, padrao: number) => Math.min(max, Math.max(min, Number(texto(f, k)) || padrao));
  const numeros = texto(f, "numerosTeste")
    .split(/[\s,;]+/)
    .map((x) => normalizarNumero(x))
    .filter(Boolean) as string[];
  const minS = n("intervaloMinSeg", 30, 7200, 180);
  await salvarConversa({
    pausado: f.get("pausado") === "on",
    somenteTeste: f.get("somenteTeste") === "on",
    numerosTeste: [...new Set(numeros)],
    limiteDia: n("limiteDia", 1, 500, 20),
    intervaloMinSeg: minS,
    intervaloMaxSeg: Math.max(minS, n("intervaloMaxSeg", 30, 14400, 480)),
  });
  return { ok: true, mensagem: "Travas salvas." };
}

export async function conectarWhatsapp(): Promise<Resultado> {
  await exigirUsuario();
  const c = await whatsapp();
  if (!c) return { ok: false, mensagem: "Escolha um provedor em Conexões → WhatsApp." };
  if (!c.conectar) return { ok: true, mensagem: "Este provedor não usa QR code." };
  try {
    await c.configurarWebhook?.();
    await c.conectar();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function desconectarWhatsapp() {
  await exigirUsuario();
  const c = await whatsapp();
  await c?.desconectar?.().catch(() => null);
}

// ------------------------------------------------------------ Prévias

export async function criarPrevia(negocioId: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const modeloId = texto(f, "modeloId");
  const valores: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("v_") && String(v).trim()) valores[k.slice(2)] = String(v).trim();
  try {
    await gerarPrevia(negocioId, modeloId, valores, autor);
    return { ok: true, mensagem: "Prévia gerada." };
  } catch (e) {
    return falha(e);
  }
}

export async function statusPrevia(id: string, status: string) {
  await exigirUsuario();
  if (!["RASCUNHO", "ENVIADA", "APROVADA", "DESCARTADA"].includes(status)) return;
  const p = await db.previa.update({ where: { id }, data: { status } });
}

// ------------------------------------------------------------ Cobranças

export async function novaCobranca(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const valor = Math.round(Number(texto(f, "valor").replace(/\./g, "").replace(",", ".")) * 100);
  const titulo = texto(f, "titulo");
  const parcelasSemJuros = texto(f, "parcelasSemJuros") === "" ? 0 : Number(texto(f, "parcelasSemJuros"));
  const pedirEnderecoEntrega = texto(f, "pedirEnderecoEntrega") === "true" || texto(f, "pedirEnderecoEntrega") === "on";
  const validadeDias = Number(texto(f, "validade")) || 7;
  if (titulo.length < 2 || titulo.length > 200) return { ok: false, mensagem: "Informe um nome de cobrança entre 2 e 200 caracteres." };
  if (!Number.isFinite(valor) || valor < 100) return { ok: false, mensagem: "Valor mínimo: R$ 1,00." };
  if (!Number.isInteger(parcelasSemJuros) || parcelasSemJuros < 0 || parcelasSemJuros > 12) return { ok: false, mensagem: "Escolha de 0 a 12 parcelas." };
  if (!Number.isInteger(validadeDias) || validadeDias < 1 || validadeDias > 90) return { ok: false, mensagem: "A validade deve ficar entre 1 e 90 dias." };
  try {
    const c = await criarCobranca({
      titulo,
      valor,
      descricao: texto(f, "descricao") || null,
      email: texto(f, "email") || null,
      nomeCliente: texto(f, "nomeCliente") || null,
      negocioId: texto(f, "negocioId") || null,
      validadeDias,
      parcelasSemJuros,
      pedirEnderecoEntrega,
    });
    if (c.emailEnvio === "enviado") {
      return { ok: true, manterAberto: true, mensagem: `Link criado e enviado para ${c.email}.`, dados: { link: c.link } };
    }
    if (c.emailEnvio === "nao_configurado" || c.emailEnvio === "falhou") {
      return {
        ok: true,
        aviso: true,
        manterAberto: true,
        mensagem: `Cobrança criada, mas o e-mail não foi enviado. Reenvie pela lista ou copie o link: ${c.link}`,
        dados: { link: c.link, emailEnviado: false },
      };
    }
    return { ok: true, mensagem: `Link criado: ${c.link}`, dados: { link: c.link } };
  } catch (e) {
    return falha(e);
  }
}

export async function reenviarLinkCobranca(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const email = texto(f, "email").toLowerCase();
  if (!email || !z.string().email().safeParse(email).success) return { ok: false, mensagem: "Digite um e-mail válido." };
  try {
    const enviado = await enviarLinkCobrancaPorEmail(id, email);
    return { ok: true, manterAberto: true, mensagem: `Link enviado para ${enviado.email}.` };
  } catch (e) {
    return falha(e);
  }
}

export async function marcarPaga(id: string) {
  await exigirUsuario();
  await confirmarPagamento(id, "manual");
}

export async function cancelarCobranca(id: string) {
  await exigirUsuario();
  await db.cobranca.updateMany({ where: { id, status: { not: "PAGA" } }, data: { status: "CANCELADA" } });
}

export async function apagarCobranca(id: string) {
  await exigirUsuario();
  const resultado = await db.cobranca.deleteMany({ where: { id, status: "CANCELADA" } });
  if (!resultado.count) {
    const cobranca = await db.cobranca.findUnique({ where: { id }, select: { status: true } });
    if (!cobranca) return;
    if (cobranca.status === "PAGA") throw new Error("Pagamentos confirmados ficam no histórico.");
    throw new Error("Cancele a cobrança antes de excluí-la.");
  }
}
