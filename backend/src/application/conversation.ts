
import { configConversa, salvarConversa, type ConfigConversa } from "@/backend/config/app";
import { db } from "@/backend/data/database";
import { checarTexto, type Violacao } from "@/backend/application/blacklist";
import { avancarEtapa, descartarNumeroSemWhatsapp, moverEtapa, registrarEvento, type Autor } from "@/backend/application/businesses";
import { salvarMidia } from "@/backend/data/media";
import { classificarRecusa, inicioDoDia, mensagemAgradecimentoRecusa, pareceAutomatica, pedidoExplicito, respostaAutomatica } from "@/backend/domain/conversationRules";
import { falhouTranscricaoAudio, podeAgendarResposta } from "@/backend/domain/audioPolicy";
import { mesmoNumero, variantes } from "@/backend/domain/phone";
import { ErroVoz, falar, transcrever } from "@/backend/integrations/voice";
import { whatsapp, type Recebida } from "@/backend/integrations/whatsApp";

/**
 * Conversa: o único caminho de envio. Toda mensagem passa pelas travas, na
 * ordem: não contatar, pausado, conversa parada, descartado, sem WhatsApp, modo teste,
 * limite diário, espaçamento entre primeiras mensagens, lista negra e conexão.
 */

export type Bloqueio =
  | "nao_encontrado"
  | "pausado"
  | "conversa_parada"
  | "nao_contatar"
  | "descartado"
  | "sem_whatsapp"
  | "prospeccao_em_andamento"
  | "modo_teste"
  | "ia_indisponivel"
  | "limite_diario"
  | "limite_prospeccao_diario"
  | "espacamento"
  | "lista_negra"
  | "sem_provedor"
  | "desconectado"
  | "sem_voz"
  | "audio_nao_verificado"
  | "fora_do_horario";

type AgendamentoRespostaIa = {
  iaRespostaEstado: "PENDENTE";
  iaRespostaAgendadaEm: Date;
  iaRespostaIniciadaEm: null;
  iaRespostaTentativas: number;
  iaRespostaErro: null;
};

async function planejarRespostaIa(soModoAutomatico = false): Promise<AgendamentoRespostaIa | null> {
  const { lerAgente } = await import("@/backend/application/aiConfig");
  const agente = await lerAgente();
  if (agente.modo === "desligado" || (soModoAutomatico && agente.modo !== "automatico")) return null;
  const { lerTravas } = await import("@/backend/application/guards");
  const atraso = (await lerTravas()).iaAtraso;
  const segundos = atraso.ligado ? atraso.minSeg + Math.random() * Math.max(0, atraso.maxSeg - atraso.minSeg) : 3;
  return {
    iaRespostaEstado: "PENDENTE",
    iaRespostaAgendadaEm: new Date(Date.now() + segundos * 1000),
    iaRespostaIniciadaEm: null,
    iaRespostaTentativas: 0,
    iaRespostaErro: null,
  };
}

export class EnvioBloqueado extends Error {
  constructor(
    readonly motivo: Bloqueio,
    mensagem: string,
    readonly extra: { liberaEm?: string | null; violacoes?: Violacao[] } = {},
  ) {
    super(mensagem);
  }
}

export const enviosDeHoje = () => db.evento.count({ where: { tipo: "MENSAGEM_ENVIADA", porAgente: true, criadoEm: { gte: inicioDoDia() } } });
/** Contatos únicos que já receberam a primeira abordagem hoje. */
export const prospeccoesIniciadasHoje = () => db.negocio.count({ where: { prospeccaoIniciadaEm: { gte: inicioDoDia() } } });

type Alvo = { whatsapp: string | null; semWhatsapp: boolean; conversaPausada: boolean; naoContatar: boolean; etapa: string; prospeccaoEmAndamento?: boolean };

async function travas(c: ConfigConversa, n: Alvo, primeira: boolean, manual: boolean, respostaEntrante = false, respostaRecusa = false): Promise<EnvioBloqueado | null> {
  const { lerTravas, dentroDoHorario } = await import("@/backend/application/guards");
  const t = await lerTravas();
  if (n.naoContatar) return new EnvioBloqueado("nao_contatar", "Este contato pediu para não receber mensagens. O envio está bloqueado até você autorizar novamente na ficha.");
  // A pausa, o modo teste, o horário e o espaçamento controlam prospecção
  // ativa. Uma resposta a uma mensagem recebida pode atender a pessoa 24/7.
  if (c.pausado && !manual && !respostaEntrante) return new EnvioBloqueado("pausado", "A conversa automática está pausada. Ligue em Conversas → Travas.");
  if (n.conversaPausada) return new EnvioBloqueado("conversa_parada", "A conversa com este negócio está parada (pediu para parar, pediu uma pessoa ou foi parada à mão).");
  if (n.etapa === "DESCARTADO" && !respostaRecusa) return new EnvioBloqueado("descartado", "Negócio descartado. Volte a etapa para conversar.");
  if (!n.whatsapp || n.semWhatsapp) return new EnvioBloqueado("sem_whatsapp", "Este negócio não tem WhatsApp.");
  if (c.somenteTeste && !respostaEntrante && !mesmoNumero(n.whatsapp, c.numerosTeste)) return new EnvioBloqueado("modo_teste", "Modo teste ligado: só envia para os números de teste.");
  if (!manual && !respostaEntrante && !dentroDoHorario(t.horario)) return new EnvioBloqueado("fora_do_horario", `Fora do horário de envio (${t.horario.inicio} às ${t.horario.fim}). Mude em Travas.`);
  if (!manual && !respostaEntrante && t.limiteDia.ligado && (await enviosDeHoje()) >= c.limiteDia) return new EnvioBloqueado("limite_diario", `Limite de ${c.limiteDia} envios por dia atingido.`);
  if (primeira && !manual && !respostaEntrante && t.espacamento.ligado && c.proximoEnvioEm && new Date(c.proximoEnvioEm) > new Date()) {
    return new EnvioBloqueado("espacamento", "Espaçamento entre primeiras mensagens: aguarde.", { liberaEm: c.proximoEnvioEm });
  }
  return null;
}

export type SituacaoEnvio = { pode: boolean; primeira: boolean; motivo?: Bloqueio; mensagem?: string; liberaEm?: string | null };

export async function situacaoEnvio(negocioId: string): Promise<SituacaoEnvio> {
  const [c, n] = await Promise.all([configConversa(), carregar(negocioId)]);
  if (!n) return { pode: false, primeira: false, motivo: "nao_encontrado", mensagem: "Negócio não encontrado." };
  if (n.prospeccaoEmAndamento) return { pode: false, primeira: n._count.eventos === 0, motivo: "prospeccao_em_andamento", mensagem: "A primeira mensagem está em andamento. Confira a conversa antes de enviar outra." };
  const primeira = n._count.eventos === 0;
  const b = await travas(c, n, primeira, false);
  return b ? { pode: false, primeira, motivo: b.motivo, mensagem: b.message, liberaEm: b.extra.liberaEm ?? null } : { pode: true, primeira };
}

const carregar = (id: string) =>
  db.negocio.findUnique({
    where: { id },
    select: { id: true, whatsapp: true, whatsappJid: true, semWhatsapp: true, conversaPausada: true, naoContatar: true, prospeccaoEmAndamento: true, etapa: true, _count: { select: { eventos: { where: { tipo: "MENSAGEM_ENVIADA" } } } } },
  });

/**
 * Envia. `manual` = uma pessoa no painel apertou enviar: ignora pausa, limite
 * diário e espaçamento (as travas de robô), mas nunca a lista negra, o modo
 * teste nem o pedido de parar.
 */
export type OpcoesEnvio = {
  manual?: boolean;
  /** Resposta solicitada por mensagem recebida: não usa as travas de prospecção ativa. */
  respostaEntrante?: boolean;
  /** Permite enviar a cortesia da recusa sem reabrir a conversa descartada. */
  respostaRecusa?: boolean;
  /** Vira nota de voz com a Voz ligada em Conexões (o texto fica como transcrição). */
  emAudio?: boolean;
  /** Escrita pela IA: aparece marcada e conta os tokens. */
  porIa?: boolean;
  tokens?: number | null;
  /** Áudio gravado no navegador (já em ogg/opus): vai como nota de voz, sem gerar voz. */
  audioPronto?: { audio: Buffer; mime: string; ptt?: boolean } | null;
  /** Marca a primeira mensagem da prospecção explícita e limpa sua reserva no mesmo commit do evento. */
  prospeccaoInicial?: boolean;
  /** Sinal local para não liberar uma reserva se o provedor falhar após iniciar o envio. */
  aoIniciarEnvio?: () => void;
};

/** Toda saída de mensagem passa por aqui, inclusive áudio gravado. Sem transcrição verificável, falha fechada. */
async function verificarSaida(texto: string, audioPronto?: OpcoesEnvio["audioPronto"], negocioId?: string): Promise<string | null> {
  let textoVerificado = texto;
  let transcricao: string | null = null;
  if (audioPronto) {
    try {
      transcricao = (await transcrever(audioPronto.audio, audioPronto.mime, { tipo: "transcricao", ...(negocioId ? { negocioId } : {}) }))?.trim() || null;
    } catch (e) {
      throw new EnvioBloqueado(
        "audio_nao_verificado",
        `Não foi possível conferir o áudio. ${e instanceof Error ? e.message : "Confira a conexão de Transcrição."} Nada foi enviado.`,
      );
    }
    if (!transcricao) {
      throw new EnvioBloqueado("audio_nao_verificado", "Não há transcrição para conferir este áudio. Conecte um serviço em Conexões → Transcrição. Nada foi enviado.");
    }
    textoVerificado = transcricao;
  }

  const lista = await checarTexto(textoVerificado);
  if (!lista.ok) {
    throw new EnvioBloqueado(
      "lista_negra",
      `O texto tem ${lista.violacoes.length === 1 ? "um termo" : `${lista.violacoes.length} termos`} da lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}.`,
      { violacoes: lista.violacoes },
    );
  }
  return transcricao;
}

export async function enviarMensagem(negocioId: string, texto: string, autor: Autor, opcoes: OpcoesEnvio = {}) {
  const manual = !!opcoes.manual;
  const [c, n] = await Promise.all([configConversa(), carregar(negocioId)]);
  if (!n) throw new EnvioBloqueado("nao_encontrado", "Negócio não encontrado.");
  if (n.prospeccaoEmAndamento && !opcoes.prospeccaoInicial) throw new EnvioBloqueado("prospeccao_em_andamento", "A primeira mensagem está em andamento. Confira a conversa antes de enviar outra.");
  const primeira = n._count.eventos === 0 && !opcoes.respostaEntrante;
  const b = await travas(c, n, primeira, manual, !!opcoes.respostaEntrante, !!opcoes.respostaRecusa);
  if (b) throw b;

  const transcricaoAudio = await verificarSaida(texto, opcoes.audioPronto, negocioId);

  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", "Nenhum WhatsApp ligado. Escolha um em Conexões.");
  if ((await cliente.situacao()).estado !== "conectado") throw new EnvioBloqueado("desconectado", "O WhatsApp não está conectado.");

  let destino = n.whatsappJid;
  if (!destino) {
    destino = await cliente.verificar(n.whatsapp!);
    if (!destino) {
      await descartarNumeroSemWhatsapp(n.id, n.whatsapp!, autor);
      throw new EnvioBloqueado("sem_whatsapp", "Este número não tem WhatsApp.");
    }
    await db.negocio.update({ where: { id: n.id }, data: { whatsappJid: destino } });
  }

  // A voz é gerada antes de reservar a vaga: se a voz falhar, nada foi gasto.
  let fala: { audio: Buffer; mime: string; arquivo: string; transcricao?: string | null } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, transcricao: transcricaoAudio, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    try {
      const f = await falar(texto, { tipo: "voz", negocioId });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      throw new EnvioBloqueado("sem_voz", e instanceof ErroVoz ? e.message : `Não deu para gerar a voz: ${e instanceof Error ? e.message : e}`);
    }
  }

  // Reserva atômica da vaga da primeira mensagem antes de enviar.
  if (primeira && !manual && !opcoes.respostaEntrante && (await import("@/backend/application/guards").then((m) => m.lerTravas())).espacamento.ligado) {
    const min = Math.max(30, c.intervaloMinSeg);
    const max = Math.max(min, c.intervaloMaxSeg);
    const proximo = new Date(Date.now() + (min + Math.random() * (max - min)) * 1000).toISOString();
    await db.$transaction(async (tx) => {
      const linha = await tx.config.findUnique({ where: { chave: "conversa" } });
      const atual = linha ? (JSON.parse(linha.valor) as Partial<typeof c>) : {};
      const prox = atual.proximoEnvioEm ? new Date(atual.proximoEnvioEm) : null;
      if (prox && prox.getTime() > Date.now()) {
        const espera = Math.ceil((prox.getTime() - Date.now()) / 1000);
        throw new EnvioBloqueado("espacamento", `Aguardando intervalo entre envios (${espera} s).`, { liberaEm: prox.toISOString() });
      }
      await tx.config.upsert({
        where: { chave: "conversa" },
        create: { chave: "conversa", valor: JSON.stringify({ ...c, proximoEnvioEm: proximo }) },
        update: { valor: JSON.stringify({ ...atual, proximoEnvioEm: proximo }) },
      });
    });
  }

  if (opcoes.prospeccaoInicial) {
    const atual = await carregar(negocioId);
    if (atual?.etapa !== "VALIDADO" || atual.conversaPausada || atual._count.eventos > 0) {
      throw new EnvioBloqueado("conversa_parada", "A conversa mudou antes do envio.");
    }
  }
  opcoes.aoIniciarEnvio?.();
  const r = fala ? await cliente.enviarAudio(destino, fala.audio, fala.mime) : await cliente.enviar(destino, texto, { primeira });
  const evento = await db.$transaction(async (tx) => {
    const e = await registrarEvento(
      {
        negocioId: n.id,
        ...autor,
        tipo: "MENSAGEM_ENVIADA",
        texto: fala ? "[áudio]" : texto,
        externoId: r.id,
        porAgente: !manual,
        criadoEm: r.em,
        porIa: opcoes.porIa,
        tokens: opcoes.tokens ?? null,
        ...(fala ? { midia: "audio", midiaArquivo: fala.arquivo, transcricao: opcoes.audioPronto ? (fala.transcricao ?? null) : texto } : {}),
      },
      tx,
    );
    if (opcoes.prospeccaoInicial) {
      await tx.negocio.update({ where: { id: n.id }, data: { prospeccaoEmAndamento: false, prospeccaoEmAndamentoEm: null, prospeccaoIniciadaEm: new Date() } });
    }
    await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: new Date() } });
    await avancarEtapa(n.id, "CONTATADO", autor, tx);
    return e;
  });
  return { eventoId: evento.id, externoId: r.id, enviadaEm: evento.criadoEm, primeira };
}

/** Áudio que chegou: guarda o arquivo e transcreve (se houver Transcrição ligada). */
async function processarAudio(a: NonNullable<Recebida["audio"]>, negocioId: string | null = null): Promise<{ arquivo: string | null; transcricao: string | null; falha: string | null }> {
  let dados: Buffer | null = null;
  let falha: string | null = null;
  try {
    dados = a.base64 ? Buffer.from(a.base64, "base64") : a.buscar ? await a.buscar() : null;
  } catch (e) {
    falha = e instanceof Error ? e.message : String(e);
    console.error("[conversa] áudio não baixou:", falha);
  }
  if (!dados?.length) return { arquivo: null, transcricao: null, falha: falha ?? "O áudio não chegou completo ao servidor." };
  const arquivo = await salvarMidia(dados, a.mime).catch(() => null);
  let transcricao: string | null = null;
  try {
    transcricao = (await transcrever(dados, a.mime, { tipo: "transcricao", negocioId }))?.trim() || null;
  } catch (e) {
    falha = e instanceof Error ? e.message : String(e);
    console.error("[conversa] transcrição falhou:", falha);
  }
  if (!transcricao && !falha) falha = "Nenhum serviço de transcrição está ligado ou a transcrição voltou vazia.";
  return { arquivo, transcricao, falha };
}

/** Transcreve de novo um áudio já guardado (botão "Transcrever" e API). */
export async function retranscrever(eventoId: string) {
  const { lerMidia } = await import("@/backend/data/media");
  const e = await db.evento.findUnique({ where: { id: eventoId }, select: { midiaArquivo: true, negocioId: true } });
  const m = e?.midiaArquivo ? await lerMidia(e.midiaArquivo) : null;
  if (!m) throw new Error("Este evento não tem áudio guardado.");
  const t = await transcrever(m.dados, m.mime, { tipo: "transcricao", negocioId: e!.negocioId });
  if (t === null) throw new Error("Nenhuma Transcrição ligada. Conecte uma em Conexões → Transcrição.");
  await db.evento.update({ where: { id: eventoId }, data: { transcricao: t } });
  return t;
}

function erroDuplicado(erro: unknown): boolean {
  const e = erro as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Quem mandou mensagem e não está na esteira: vai para "Todas as conversas". */
async function gravarAvulsa(m: Recebida, conteudo: { texto: string; midia: string | null; arquivo: string | null; transcricao: string | null; iaRespostaErro?: string | null }, quando: Date, agendamento?: AgendamentoRespostaIa | null) {
  if (await db.mensagemAvulsa.findUnique({ where: { externoId: m.id }, select: { id: true } })) return "repetida" as const;
  const telefone = m.telefone ?? (m.destino.includes("@s.whatsapp.net") || /^\d+$/.test(m.destino) ? m.destino.split("@")[0] : null);
  try {
    return await db.$transaction(async (tx) => {
      const conversa = await tx.conversaAvulsa.upsert({
        where: { jid: m.destino },
        update: { ultimaEm: quando, ...(m.nome && !m.deMim ? { nome: m.nome } : {}), ...(telefone ? { telefone } : {}), ...(m.deMim ? { naoLidas: 0 } : { naoLidas: { increment: 1 } }), ...(conteudo.iaRespostaErro ? { conversaPausada: true } : {}) },
        create: { jid: m.destino, telefone, nome: m.deMim ? null : (m.nome ?? null), ultimaEm: quando, naoLidas: m.deMim ? 0 : 1, conversaPausada: !!conteudo.iaRespostaErro },
      });
      await tx.mensagemAvulsa.create({
        data: {
          conversaId: conversa.id,
          externoId: m.id,
          deMim: m.deMim,
          texto: conteudo.texto.slice(0, 4000),
          midia: conteudo.midia,
          midiaArquivo: conteudo.arquivo,
          transcricao: conteudo.transcricao,
          automatica: !m.deMim && pareceAutomatica(conteudo.texto),
          criadoEm: quando,
          ...(conteudo.iaRespostaErro ? { iaRespostaEstado: "IGNORADA", iaRespostaErro: conteudo.iaRespostaErro } : {}),
          ...(agendamento ?? {}),
        },
      });
      return "avulsa" as const;
    });
  } catch (erro) {
    if (erroDuplicado(erro)) return "repetida" as const;
    throw erro;
  }
}

/** Grava a mensagem que chegou no negócio certo e move a etapa. Número fora da esteira vira conversa avulsa. */
export async function receberMensagem(m: Recebida): Promise<"gravada" | "repetida" | "sem_negocio" | "avulsa"> {
  if (await db.evento.findUnique({ where: { externoId: m.id }, select: { id: true } })) return "repetida";
  const vs = variantes(m.telefone ?? m.destino.split("@")[0]);
  const n = await db.negocio.findFirst({
    where: { OR: [{ whatsappJid: m.destino }, ...(vs.length ? [{ whatsapp: { in: vs } }] : [])] },
    orderBy: { criadoEm: "asc" },
    select: { id: true, whatsappJid: true, etapa: true, naoContatar: true, conversaPausada: true },
  });
  const quando = Number.isFinite(m.em.getTime()) && m.em.getTime() <= Date.now() ? m.em : new Date();

  // Áudio: arquivo + transcrição. As regras (automática, parar, humano) rodam sobre o texto transcrito.
  const audio = m.audio ? await processarAudio(m.audio, n?.id ?? null) : null;
  const midia = audio ? { midia: "audio", midiaArquivo: audio.arquivo, transcricao: audio.transcricao } : {};
  const transcricaoFalhou = !m.deMim && falhouTranscricaoAudio(!!m.audio, audio?.transcricao);
  const falhaTranscricao = transcricaoFalhou ? audio?.falha ?? "A transcrição não retornou texto." : null;
  const erroIaAudio = falhaTranscricao ? `Falha na transcrição: ${falhaTranscricao}` : null;
  const texto = audio ? (audio.transcricao ?? "[áudio]") : m.texto;

  if (!n) {
    const conversaExistente = await db.conversaAvulsa.findUnique({ where: { jid: m.destino }, select: { conversaPausada: true } });
    const podeResponderAvulsa = !m.deMim && podeAgendarResposta(!!m.audio, audio?.transcricao, !!conversaExistente?.conversaPausada) && !pedidoExplicito(texto) && !classificarRecusa(texto);
    const agendamento = podeResponderAvulsa ? await planejarRespostaIa(true) : null;
    const resultado = await gravarAvulsa(m, { texto: audio ? "[áudio]" : m.texto, midia: audio ? "audio" : null, arquivo: audio?.arquivo ?? null, transcricao: audio?.transcricao ?? null, iaRespostaErro: erroIaAudio }, quando, agendamento);
    if (resultado === "avulsa" && agendamento) {
      const { agendarRespostaAvulsa } = await import("@/backend/application/aiAgent");
      agendarRespostaAvulsa(m.destino, m.id, !!audio);
    }
    return resultado;
  }
  const jid = n.whatsappJid ? {} : { whatsappJid: m.destino };

  if (m.deMim) {
    try {
      await db.$transaction(async (tx) => {
        await registrarEvento({ negocioId: n.id, agente: "VOCE", tipo: "MENSAGEM_ENVIADA", texto: audio ? "[áudio]" : m.texto, externoId: m.id, criadoEm: quando, ...midia }, tx);
        if (!n.whatsappJid) await tx.negocio.update({ where: { id: n.id }, data: jid });
        await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: quando } });
        await avancarEtapa(n.id, "CONTATADO", { agente: "CONVERSA" }, tx);
      });
    } catch (erro) {
      if (erroDuplicado(erro)) return "repetida";
      throw erro;
    }
    return "gravada";
  }

  const automatica = !audio && respostaAutomatica(texto);
  const recusa = falhaTranscricao ? null : classificarRecusa(texto);
  const podeResponder = podeAgendarResposta(!!m.audio, audio?.transcricao, n.conversaPausada) && !recusa && !n.naoContatar;
  const pedido = automatica || falhaTranscricao ? null : pedidoExplicito(texto);
  const agendamento = podeResponder && !pedido ? await planejarRespostaIa() : null;

  let evento;
  try {
    evento = await db.$transaction(async (tx) => {
      const e = await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "RESPOSTA_RECEBIDA", texto: audio ? (audio.transcricao ?? "[áudio]") : m.texto, externoId: m.id, automatica, criadoEm: quando, ...midia, ...(erroIaAudio ? { iaRespostaEstado: "IGNORADA", iaRespostaErro: erroIaAudio } : {}), ...(agendamento ?? {}) }, tx);
      await tx.negocio.update({
        where: { id: n.id },
        data: {
          ...jid,
          ...(falhaTranscricao ? { conversaPausada: true } : {}),
          ...(automatica ? { respostaAutomatica: true } : {}),
          ...(pedido === "humano" ? { conversaPausada: true } : {}),
          ...(recusa === "nao_contatar" ? { naoContatar: true, conversaPausada: true } : {}),
          ...(recusa === "retomar" ? { conversaPausada: true } : {}),
        },
      });
      if (falhaTranscricao) {
        await registrarEvento({
          negocioId: n.id,
          agente: "CONVERSA",
          tipo: "NOTA",
          texto: `A IA foi pausada porque a transcrição do áudio falhou. Confira o áudio recebido no WhatsApp e responda manualmente; nenhuma resposta automática foi enviada. Detalhe técnico: ${falhaTranscricao}`,
        }, tx);
      }
      if (recusa === "nao_contatar" && !n.naoContatar && n.etapa !== "FECHADO") {
        const motivo = "nao_contatar";
        if (n.etapa === "DESCARTADO") {
          await tx.negocio.update({ where: { id: n.id }, data: { motivoDescarte: motivo } });
        } else {
          await moverEtapa(n.id, "DESCARTADO", { agente: "CONVERSA" }, { motivo }, tx);
        }
      } else if (recusa === "sem_interesse" && !n.naoContatar && n.etapa !== "FECHADO") {
        if (n.etapa === "DESCARTADO") {
          await tx.negocio.update({ where: { id: n.id }, data: { motivoDescarte: "sem_interesse" } });
        } else {
          await moverEtapa(n.id, "DESCARTADO", { agente: "CONVERSA" }, { motivo: "sem_interesse" }, tx);
        }
      } else if (recusa === "retomar" && !n.naoContatar && n.etapa !== "FECHADO") {
        await avancarEtapa(n.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
      } else if (podeResponder) {
        await avancarEtapa(n.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
      }
      if (recusa && !n.naoContatar) {
        const textoNota = recusa === "nao_contatar"
          ? "Pediu para não receber mensagens. Envios bloqueados até autorização manual."
          : recusa === "sem_interesse"
            ? n.etapa === "FECHADO" ? "Recusou uma nova oferta. Nenhuma nova abordagem será feita." : "Recusou a abordagem. Negócio descartado por falta de interesse."
            : "Pediu para retomar a conversa depois. Mensagens automáticas pausadas; confirme quando retomar.";
        await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "NOTA", texto: textoNota }, tx);
      } else if (pedido === "humano") {
        await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "NOTA", texto: "Pediu para falar com uma pessoa. Conversa parada." }, tx);
      }
      return e;
    });
  } catch (erro) {
    if (erroDuplicado(erro)) return "repetida";
    throw erro;
  }

  // Resposta recebida: a IA responde depois de um atraso, sem segurar o webhook.
  if (agendamento) {
    const { agendarResposta } = await import("@/backend/application/aiAgent");
    agendarResposta(n.id, evento.id, !!audio);
  }
  const cortesia = mensagemAgradecimentoRecusa(recusa);
  if (cortesia && !n.naoContatar && !n.conversaPausada) {
    const jaAgradeceu = await db.evento.findFirst({
      where: { negocioId: n.id, tipo: "MENSAGEM_ENVIADA", agente: "CONVERSA", texto: cortesia },
      select: { id: true },
    });
    if (!jaAgradeceu) {
      try {
        await enviarMensagem(n.id, cortesia, { agente: "CONVERSA" }, { respostaEntrante: true, respostaRecusa: true });
      } catch (falha) {
        console.error("[conversa] cortesia da recusa não enviada:", falha instanceof Error ? falha.message : falha);
        await registrarEvento({
          negocioId: n.id,
          agente: "CONVERSA",
          tipo: "NOTA",
          texto: "A recusa foi registrada, mas não foi possível enviar a mensagem de cortesia. Confira a conexão do WhatsApp antes de responder manualmente.",
        });
      }
    }
  }
  return "gravada";
}

// ------------------------------------------------------------------ conversas avulsas

/** Envio numa conversa avulsa (fora da esteira): só do painel, com lista negra e modo teste. */
export async function enviarAvulsa(conversaId: string, texto: string, opcoes: { emAudio?: boolean; audioPronto?: OpcoesEnvio["audioPronto"]; porIa?: boolean } = {}) {
  const [c, conv] = await Promise.all([configConversa(), db.conversaAvulsa.findUnique({ where: { id: conversaId } })]);
  if (!conv) throw new EnvioBloqueado("nao_encontrado", "Conversa não encontrada.");
  if (c.somenteTeste && !opcoes.porIa && !mesmoNumero(conv.telefone ?? conv.jid.split("@")[0], c.numerosTeste)) throw new EnvioBloqueado("modo_teste", "Modo teste ligado: só envia para os números de teste.");
  const transcricaoAudio = await verificarSaida(texto, opcoes.audioPronto);
  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", "Nenhum WhatsApp ligado. Escolha um em Conexões.");
  if ((await cliente.situacao()).estado !== "conectado") throw new EnvioBloqueado("desconectado", "O WhatsApp não está conectado.");
  let fala: { audio: Buffer; mime: string; arquivo: string; transcricao?: string | null } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, transcricao: transcricaoAudio, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    try {
      const f = await falar(texto, { tipo: "voz" });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      throw new EnvioBloqueado("sem_voz", e instanceof Error ? e.message : String(e));
    }
  }
  const r = fala ? await cliente.enviarAudio(conv.jid, fala.audio, fala.mime) : await cliente.enviar(conv.jid, texto, { primeira: false });
  await db.$transaction(async (tx) => {
    await tx.mensagemAvulsa.create({ data: { conversaId: conv.id, externoId: r.id, deMim: true, texto: fala ? "[áudio]" : texto, automatica: !!opcoes.porIa, ...(fala ? { midia: "audio", midiaArquivo: fala.arquivo, transcricao: opcoes.audioPronto ? (fala.transcricao ?? null) : texto } : {}), criadoEm: r.em } });
    await tx.conversaAvulsa.update({ where: { id: conv.id }, data: { ultimaEm: r.em, naoLidas: 0 } });
  });
  return { externoId: r.id };
}

/** Põe a conversa avulsa na esteira: cria o negócio e leva as mensagens junto. */
export async function avulsaParaNegocio(conversaId: string, nome: string | null, autor: Autor) {
  const conv = await db.conversaAvulsa.findUnique({ where: { id: conversaId }, include: { mensagens: { orderBy: { criadoEm: "asc" } } } });
  if (!conv) throw new Error("Conversa não encontrada.");
  const { criarNegocio } = await import("@/backend/application/businesses");
  const numero = conv.telefone?.replace(/^55(?=\d{10,11}$)/, "") ?? null;
  const r = await criarNegocio({ nome: (nome || conv.nome || numero || "Contato do WhatsApp").slice(0, 120), whatsapp: numero, origem: "whatsapp" }, autor);
  await db.$transaction(async (tx) => {
    await tx.negocio.update({ where: { id: r.negocio.id }, data: { whatsappJid: conv.jid, contatadoEm: conv.mensagens.find((x) => x.deMim)?.criadoEm ?? null, conversaPausada: conv.conversaPausada } });
    for (const x of conv.mensagens) {
      if (x.externoId && (await tx.evento.findUnique({ where: { externoId: x.externoId }, select: { id: true } }))) continue;
      await registrarEvento(
        { negocioId: r.negocio.id, agente: x.deMim ? "VOCE" : "CONVERSA", tipo: x.deMim ? "MENSAGEM_ENVIADA" : "RESPOSTA_RECEBIDA", texto: x.texto, externoId: x.externoId, automatica: x.automatica, criadoEm: x.criadoEm, midia: x.midia, midiaArquivo: x.midiaArquivo, transcricao: x.transcricao, lidaEm: new Date() },
        tx,
      );
    }
    if (conv.mensagens.some((x) => !x.deMim && !x.automatica)) await avancarEtapa(r.negocio.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
    else if (conv.mensagens.some((x) => x.deMim)) await avancarEtapa(r.negocio.id, "CONTATADO", { agente: "CONVERSA" }, tx);
    const falhaTranscricao = conv.mensagens.find((x) => x.iaRespostaErro?.startsWith("Falha na transcrição:"))?.iaRespostaErro;
    if (falhaTranscricao) {
      await registrarEvento({ negocioId: r.negocio.id, agente: "CONVERSA", tipo: "NOTA", texto: `A conversa foi transferida da lista avulsa com a IA pausada por falha de transcrição. ${falhaTranscricao}` }, tx);
    }
    await tx.conversaAvulsa.delete({ where: { id: conv.id } });
  });
  return r.negocio.id;
}
