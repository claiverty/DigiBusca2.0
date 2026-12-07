/** Decides whether a lead can receive its first AI prospecting message. */
export function estadoDaProspeccao(lead) {
  if (!lead) return "nao_encontrado";
  if (lead.prospeccaoEmAndamento) return "em_andamento";
  if (lead.prospeccaoIniciadaEm || lead.contatadoEm || lead.mensagemEnviada) return "ja_iniciada";
  if (lead.etapa !== "ENCONTRADO") return "fora_da_etapa";
  if (lead.conversaPausada) return "conversa_pausada";
  if (!lead.whatsapp || lead.semWhatsapp) return "sem_whatsapp";
  return "liberada";
}

export function fluxoDaConversa(iniciadaPelaEquipe) {
  return iniciadaPelaEquipe === true ? "prospeccao" : "receptivo";
}

/** A abertura tem formato fixo e não usa o nome de cadastro, que pode ser o da empresa. */
export function saudacaoInicial(agora = new Date(), fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo") {
  const hora = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, hour: "numeric", hourCycle: "h23" }).format(agora));
  const periodo = hora < 12 ? "bom dia" : hora < 18 ? "boa tarde" : "boa noite";
  return `Oi, ${periodo}! Tudo bem?`;
}
