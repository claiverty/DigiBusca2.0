/** Decides whether a lead can receive its first AI prospecting message. */
export function estadoDaProspeccao(lead, etapaEsperada = "ENCONTRADO") {
  if (!lead) return "nao_encontrado";
  if (lead.prospeccaoEmAndamento) return "em_andamento";
  if (lead.prospeccaoIniciadaEm || lead.contatadoEm || lead.mensagemEnviada) return "ja_iniciada";
  if (lead.etapa !== etapaEsperada) return "fora_da_etapa";
  if (lead.naoContatar) return "nao_contatar";
  if (lead.conversaPausada) return "conversa_pausada";
  if (!lead.whatsapp || lead.semWhatsapp) return "sem_whatsapp";
  return "liberada";
}

export function fluxoDaConversa(iniciadaPelaEquipe) {
  return iniciadaPelaEquipe === true ? "prospeccao" : "receptivo";
}

const SAUDACOES = {
  manha: [
    "Oi, bom dia",
    "Bom dia, tudo bem?",
    "Opa, bom dia",
    "Oi, tudo bem?",
    "Bom dia, tudo joia?",
    "Olá, bom dia",
    "Opa, beleza?",
    "Oi, tudo certo?",
    "Bom dia, como vai?",
  ],
  tarde: [
    "Oi, boa tarde",
    "Boa tarde, tudo bem?",
    "Opa, boa tarde",
    "Oi, tudo bem?",
    "Boa tarde, tudo joia?",
    "Olá, boa tarde",
    "Opa, beleza?",
    "Oi, tudo certo?",
    "Boa tarde, como vai?",
  ],
  noite: [
    "Oi, boa noite",
    "Boa noite, tudo bem?",
    "Opa, boa noite",
    "Oi, tudo bem?",
    "Boa noite, tudo joia?",
    "Olá, boa noite",
    "Opa, beleza?",
    "Oi, tudo certo?",
    "Boa noite, como vai?",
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
