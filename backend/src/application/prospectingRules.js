/** Decides whether a lead can receive its first AI prospecting message. */
export function estadoDaProspeccao(lead, etapaEsperada = "ENCONTRADO") {
  if (!lead) return "nao_encontrado";
  if (lead.prospeccaoEmAndamento) return "em_andamento";
  if (lead.prospeccaoIniciadaEm || lead.contatadoEm || lead.mensagemEnviada) return "ja_iniciada";
  if (lead.etapa !== etapaEsperada) return "fora_da_etapa";
  if (lead.conversaPausada) return "conversa_pausada";
  if (!lead.whatsapp || lead.semWhatsapp) return "sem_whatsapp";
  return "liberada";
}

export function fluxoDaConversa(iniciadaPelaEquipe) {
  return iniciadaPelaEquipe === true ? "prospeccao" : "receptivo";
}

/** A abertura varia entre saudações curtas, sem usar o nome de cadastro. */
export function saudacaoInicial(agora = new Date(), fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo", sortear = Math.random) {
  const hora = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, hour: "numeric", hourCycle: "h23" }).format(agora));
  const periodo = hora < 12 ? "bom dia" : hora < 18 ? "boa tarde" : "boa noite";
  const inicio = periodo[0].toUpperCase() + periodo.slice(1);
  const opcoes = [
    `Oi, ${periodo}! Tudo bem?`,
    `Olá, ${periodo}! Tudo certo?`,
    `${inicio}! Tudo bem por aí?`,
  ];
  return opcoes[Math.floor(sortear() * opcoes.length)];
}
