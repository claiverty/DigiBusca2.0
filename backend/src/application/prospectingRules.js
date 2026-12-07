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

const SAUDACOES = {
  manha: [
    "Oi, bom dia! Tudo bem?",
    "Bom dia! Como vai?",
    "Olá, bom dia! Tudo certo por aí?",
    "Oi! Como você está?",
    "Bom dia, tudo bem com você?",
    "Olá! Como estão as coisas por aí?",
  ],
  tarde: [
    "Oi, boa tarde! Tudo bem?",
    "Boa tarde! Como vai?",
    "Olá, boa tarde! Tudo certo por aí?",
    "Oi! Como você está?",
    "Boa tarde, tudo bem com você?",
    "Olá! Como estão as coisas por aí?",
  ],
  noite: [
    "Oi, boa noite! Tudo bem?",
    "Boa noite! Como vai?",
    "Olá, boa noite! Tudo certo por aí?",
    "Oi! Como você está?",
    "Boa noite, tudo bem com você?",
    "Olá! Como estão as coisas por aí?",
  ],
};

function periodoDe(agora, fuso) {
  const hora = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, hour: "numeric", hourCycle: "h23" }).format(agora));
  return hora < 12 ? "manha" : hora < 18 ? "tarde" : "noite";
}

/** Embaralha saudações curtas e evita repetir até todas do período serem usadas. */
export function criarRotacaoSaudacoes(sortear = Math.random) {
  const sacolas = new Map();
  let ultima = null;

  return (agora = new Date(), fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo") => {
    const periodo = periodoDe(agora, fuso);
    let sacola = sacolas.get(periodo) ?? [];
    if (!sacola.length) {
      sacola = [...SAUDACOES[periodo]];
      for (let i = sacola.length - 1; i > 0; i--) {
        const j = Math.min(i, Math.max(0, Math.floor(sortear() * (i + 1))));
        [sacola[i], sacola[j]] = [sacola[j], sacola[i]];
      }
    }

    if (sacola.length > 1 && sacola[0] === ultima) {
      const outra = sacola.findIndex((frase, i) => i > 0 && frase !== ultima);
      [sacola[0], sacola[outra]] = [sacola[outra], sacola[0]];
    }
    const saudacao = sacola.shift();
    sacolas.set(periodo, sacola);
    ultima = saudacao;
    return saudacao;
  };
}

const rotacaoSaudacoes = criarRotacaoSaudacoes();

/** A abertura varia entre saudações curtas, sem usar o nome de cadastro. */
export function saudacaoInicial(agora = new Date(), fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo", sortear) {
  if (sortear) {
    const opcoes = SAUDACOES[periodoDe(agora, fuso)];
    const indice = Math.min(opcoes.length - 1, Math.max(0, Math.floor(sortear() * opcoes.length)));
    return opcoes[indice];
  }
  return rotacaoSaudacoes(agora, fuso);
}
