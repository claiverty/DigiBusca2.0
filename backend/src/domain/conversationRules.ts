/**
 * Regras puras da conversa: reconhecer resposta automática (menu, ausência,
 * boas-vindas), recusa comercial e pedido explícito (parar / falar com uma pessoa).
 */

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function pareceAutomatica(corpo: string): boolean {
  const t = normalizar(corpo);
  const linkAgenda = /(?:https?:\/\/|www\.)\S*(?:topagenda|booksy|trinks|vagaro|agenda(?:click|pro)?|salao99|avec)\S*/i.test(corpo);
  const horario =
    /\b(?:seg(?:unda)?(?:\s*(?:a|ate|-)\s*sex(?:ta)?)?|sab(?:ado)?|dom(?:ingo)?)\b[^\n]{0,45}\b\d{1,2}(?::\d{2})?\s*(?:h|:|-|as)\s*\d{0,2}/.test(t) &&
    /(?:\n|;|\|).{0,20}\b(?:sab(?:ado)?|dom(?:ingo)?|seg(?:unda)?)\b/.test(t);
  const menu = /(?:^|\n)\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,}(?:\n\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,})+/i.test(t);
  return (
    /\b(mensagem automatica|resposta automatica|atendimento (automatico|virtual)|assistente virtual|seja (muito )?bem-vind[oa]|bem-vind[oa] (ao|a|a nossa|em)|como (?:eu )?(?:posso|podemos) (?:te )?ajudar|agradece (o )?seu contato|obrigad[oa] por (entrar em contato|sua mensagem)|recebemos (sua|a sua) mensagem|sua mensagem (foi )?recebida|responderemos (em breve|assim que possivel)|retornaremos (em breve|assim que possivel)|logo (responderemos|retornaremos)|aguarde (um momento|nosso atendimento)|horario de (atendimento|funcionamento)|fora do horario|digite|escolha uma opcao|menu de opcoes|em breve (um|nosso) atendente|link para agendar|baixe? o app)\b/.test(t) ||
    linkAgenda ||
    horario ||
    menu
  );
}

/** Reconhece uma saudação simples; etapas interativas são tratadas separadamente abaixo. */
export function saudacaoAutomaticaRespondivel(texto: string): boolean {
  const t = normalizar(texto).replace(/\s+/g, " ").trim();
  if (!t || t.length > 280) return false;

  const bloqueios = /\b(assistente virtual|atendente virtual|sou (?:um )?(?:bot|robo)|atendimento automatico|mensagem automatica|resposta automatica|recebemos (?:a )?sua mensagem|sua mensagem (?:foi )?recebida|obrigad[oa]s? por (?:entrar em contato|sua mensagem|seu contato)|agradecemos (?:o )?seu contato|responderemos (?:em breve|assim que possivel)|retornaremos (?:em breve|assim que possivel)|fora do horario|horario de atendimento|digite|escolha (?:uma )?opcao|menu de opcoes|(?:me )?(?:informe|fale|diga) (?:o )?seu nome|qual (?:e )?seu nome)\b/;
  if (bloqueios.test(t)) return false;

  const saudacao = /\b(oi|ola|opa|bom dia|boa tarde|boa noite|seja bem-vind[oa]|bem-vind[oa])\b/.test(t);
  const convite = /\b(como (?:eu )?(?:posso|podemos) (?:te )?ajudar|em que (?:posso|podemos) ajudar|no que (?:posso|podemos) ajudar|posso (?:te )?ajudar)\b/.test(t);
  return saudacao && (convite || t.length <= 90);
}

/** Permite seguir perguntas e etapas de uma recepção automática até chegar a uma pessoa. */
export function respostaAutomaticaInterativa(texto: string): boolean {
  const t = normalizar(texto).replace(/\s+/g, " ").trim();
  if (!t || t.length > 1200) return false;

  const ausencia = /\b(fora do horario|nao estamos (?:disponiveis|atendendo)|estamos (?:fechados|indisponiveis)|responderemos (?:em breve|assim que possivel)|retornaremos (?:em breve|assim que possivel)|voltamos (?:amanha|em)|aguarde (?:nosso horario|ate))\b/;
  const pergunta = /[?？]/.test(texto) || /\b(qual (?:e )?(?:o )?seu nome|como (?:posso|podemos) ajudar|quem (?:esta|fala)|com quem (?:gostaria|deseja) falar|pode me dizer|me (?:fale|diga|informe)|informe|digite|escolha|selecione|responda|tecle|aperte|opcao|opcoes)\b/.test(t);
  const confirmacao = /\b(obrigad[oa]s? por (?:entrar em contato|sua mensagem|seu contato)|agradecemos (?:o )?seu contato|recebemos (?:a )?sua mensagem|sua mensagem (?:foi )?recebida|mensagem recebida)\b/.test(t);
  if ((ausencia.test(t) || confirmacao) && !pergunta) return false;

  return saudacaoAutomaticaRespondivel(texto) || pergunta;
}

/** Evita responder de novo ao mesmo texto automático. `eventos` vem do mais antigo ao mais novo. */
export function respostaAutomaticaRepetidaJaRespondida(
  eventos: readonly { id: string; tipo: string; automatica: boolean; texto: string }[],
  eventoId: string,
): boolean {
  const atual = eventos.findIndex((e) => e.id === eventoId);
  if (atual < 0) return false;
  const assinatura = (texto: string) => normalizar(texto).replace(/[^a-z0-9]+/g, " ").trim();
  const atualAssinatura = assinatura(eventos[atual].texto);
  if (!atualAssinatura) return false;

  return eventos.slice(0, atual).some((e, i) => {
    if (e.tipo !== "RESPOSTA_RECEBIDA" || !e.automatica || assinatura(e.texto) !== atualAssinatura) return false;
    return eventos.slice(i + 1, atual).some((seguinte) => seguinte.tipo === "MENSAGEM_ENVIADA" || seguinte.tipo === "RASCUNHO_IA");
  });
}

/** Só o conteúdo indica resposta automática; uma pessoa pode responder em poucos segundos. */
export function respostaAutomatica(texto: string): boolean {
  return pareceAutomatica(texto);
}

/** Diferencia uma recusa comercial de um pedido explícito para não contatar. */
export function classificarRecusa(corpo: string): "nao_contatar" | "sem_interesse" | "retomar" | null {
  const t = normalizar(corpo).replace(/\s+/g, " ").trim();
  const optOut =
    /\b(?:(?:pare|para|parem) de (?:me )?(?:mandar|enviar|chamar|ligar|contatar|procurar)|nao (?:me )?(?:mande|manda|envie|envia|chame|chama|ligue|liga|contate|contata|procure|procura) (?:mais )?(?:mensagens?|contato|ligacoes?)?|nao quero (?:mais )?(?:receber )?(?:mais )?(?:mensagens?|contato|ligacoes?)|nao quero (?:mais )?receber (?:mais )?(?:novas? )?(?:mensagens?|contato|ligacoes?)|nao (?:temos|tenho) interesse em receber (?:mais )?(?:novas? )?(?:mensagens?|contato|ligacoes?)|remova (?:meu numero|meu contato)|apague (?:meu numero|meu contato)|tire (?:meu numero|meu contato)|nao entre em contato(?: comigo)?|nao me contate|nao me procure|nao autorizo (?:mais )?contato)\b/.test(t);
  if (optOut) return "nao_contatar";

  const retomada =
    /\b(?:me chama|pode me chamar|me procure|pode me procurar|fale comigo|volta a falar|volte a falar|retoma(?:r)?|retome contato|vamos conversar|podemos conversar|podemos falar|vamos falar)\b.{0,70}\b(?:depois|mais tarde|mais pra frente|amanha|semana que vem|mes que vem|proximo mes|daqui a|em (?:\d+|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))\b|\b(?:agora nao|nao agora|talvez mais pra frente|talvez depois|em outro momento|me chama depois|pode chamar depois|mais tarde|semana que vem|mes que vem|proximo mes|quando puder)\b|\bnao (?:neste momento|agora),? (?:mas )?(?:talvez )?(?:depois|mais tarde|mais pra frente|em outro momento|amanha|semana que vem|mes que vem)\b/.test(t);
  if (retomada) return "retomar";

  const recusouAtendimentoHumano =
    /\bnao (?:quero|queremos|preciso|podemos|gostaria de)\b.{0,35}\b(falar|conversar)\b.{0,25}\b(humano|pessoa|atendente)\b/.test(t);
  if (recusouAtendimentoHumano) return null;

  const recusaComercial =
    /\b(?:nao (?:tenho|temos|tem|estou com|estamos com) interesse(?: em)?|sem interesse|nao nos interessa|nao e do nosso interesse|nao precisamos|nao temos necessidade|nao (?:quero|queremos) (?:mais )?(?:contratar|comprar|adquirir|fechar|seguir com|receber (?:uma )?(?:proposta|oferta)))\b/.test(t) ||
    /\bnao (?:estamos|estou) precisando(?: mais)?\b/.test(t) ||
    /\bnao (?:quero|queremos)(?: agora)?[.!?]*$/.test(t);
  return recusaComercial ? "sem_interesse" : null;
}

/** Texto de cortesia só para recusa comercial; pedido para não contatar fica sem resposta. */
export function mensagemAgradecimentoRecusa(recusa: ReturnType<typeof classificarRecusa>): string | null {
  return recusa === "sem_interesse"
    ? "Tudo bem, obrigado por responder. Agradeço pela atenção e não vou insistir."
    : null;
}

export function pedidoExplicito(corpo: string): "humano" | "parar" | null {
  const t = normalizar(corpo);
  if (classificarRecusa(corpo) === "nao_contatar") return "parar";
  const pediuHumano =
    /\b(quero|preciso|posso|gostaria de)\b.{0,35}\b(falar|conversar)\b.{0,25}\b(humano|pessoa|atendente|alguem)\b/.test(t) ||
    /\b(?:me|pode me|por favor,? me)\s+(?:passe|transfira|encaminhe|conecte|coloque)\b.{0,25}\b(?:com|para)\b.{0,20}\b(humano|pessoa|atendente|alguem)\b/.test(t);
  const negouHumano = /\bnao (?:quero|preciso|posso|gostaria de)\b.{0,35}\b(falar|conversar)\b.{0,25}\b(humano|pessoa|atendente|alguem)\b/.test(t);
  if (pediuHumano && !negouHumano) return "humano";
  return null;
}

/** Meia-noite de hoje no fuso escolhido (padrão: São Paulo). */
export function inicioDoDia(agora = new Date(), fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo"): Date {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(agora);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: fuso, timeZoneName: "longOffset" }).formatToParts(agora).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(`${dia}T00:00:00${off === "" ? "+00:00" : off}`);
}
