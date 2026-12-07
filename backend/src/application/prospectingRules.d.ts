export type LeadParaProspeccao = {
  etapa: string;
  whatsapp?: string | null;
  semWhatsapp?: boolean;
  conversaPausada?: boolean;
  prospeccaoEmAndamento?: boolean;
  prospeccaoIniciadaEm?: Date | string | null;
  contatadoEm?: Date | string | null;
  mensagemEnviada?: boolean;
} | null;

export type EstadoProspeccao = "nao_encontrado" | "em_andamento" | "ja_iniciada" | "fora_da_etapa" | "conversa_pausada" | "sem_whatsapp" | "liberada";

export declare function estadoDaProspeccao(lead: LeadParaProspeccao, etapaEsperada?: "ENCONTRADO" | "VALIDADO"): EstadoProspeccao;

export declare function fluxoDaConversa(iniciadaPelaEquipe?: boolean): "prospeccao" | "receptivo";
export declare function criarRotacaoSaudacoes(sortear?: () => number): (agora?: Date, fuso?: string) => string;
export declare function saudacaoInicial(agora?: Date, fuso?: string, sortear?: () => number): string;
