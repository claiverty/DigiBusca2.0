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
