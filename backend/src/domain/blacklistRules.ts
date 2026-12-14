export type ItemListaNegra = {
  id?: string;
  termo: string;
  tipo: string;
  substituicao?: string | null;
  motivo?: string | null;
  ativo?: boolean;
};

export type Violacao = {
  id: string;
  termo: string;
  tipo: string;
  trecho: string;
  substituicao: string | null;
  motivo: string | null;
};

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const CLASSES_ACENTOS: Record<string, string> = {
  a: "[aáàâãä]",
  e: "[eéèêë]",
  i: "[iíìîï]",
  o: "[oóòôõö]",
  u: "[uúùûü]",
  c: "[cç]",
  n: "[nñ]",
};

function padraoDoTermo(termo: string, flexivelAcentos = false) {
  const literal = flexivelAcentos
    ? escapar(normalizar(termo).toLowerCase()).replace(/[aeioucn]/g, (ch) => CLASSES_ACENTOS[ch] ?? ch)
    : escapar(normalizar(termo));
  // Limites de palavra preservam PALAVRA/FRASE, mas símbolos como ';' e '—'
  // precisam ser encontrados mesmo quando estão grudados a uma palavra.
  return /[\p{L}\p{N}]/u.test(termo)
    ? `(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`
    : literal;
}

export function checarItensListaNegra(texto: string, itens: ItemListaNegra[]) {
  const violacoes: Violacao[] = [];
  const alvo = normalizar(texto);

  for (const item of itens) {
    if (item.ativo === false || item.tipo === "REGRA" || !item.termo) continue;
    if (item.tipo === "REGEX" && item.termo.length > 200) continue;

    let regex: RegExp;
    try {
      regex = item.tipo === "REGEX"
        ? new RegExp(item.termo, "iu")
        : new RegExp(padraoDoTermo(item.termo), "iu");
    } catch {
      continue;
    }

    const trecho = (item.tipo === "REGEX" ? texto : alvo).match(regex)?.[0];
    if (trecho) {
      violacoes.push({
        id: item.id ?? item.termo,
        termo: item.termo,
        tipo: item.tipo,
        trecho,
        substituicao: item.substituicao ?? null,
        motivo: item.motivo ?? null,
      });
    }
  }

  return { ok: violacoes.length === 0, violacoes };
}

export function limparItensListaNegra(texto: string, itens: ItemListaNegra[]) {
  let saida = texto;
  const { violacoes } = checarItensListaNegra(texto, itens);
  for (const violacao of violacoes) {
    if (violacao.substituicao === null || violacao.tipo === "REGEX") continue;
    saida = saida.replace(new RegExp(padraoDoTermo(violacao.termo, true), "giu"), violacao.substituicao);
  }
  return { texto: saida, ...checarItensListaNegra(saida, itens) };
}

/** Itens de partida: vícios de texto de IA e de abordagem fria. */
export const LISTA_INICIAL: { termo: string; tipo: string; substituicao?: string; motivo: string }[] = [
  { termo: "espero que esteja bem", tipo: "FRASE", motivo: "Abertura de robô; ninguém fala assim no WhatsApp." },
  { termo: "venho por meio desta", tipo: "FRASE", motivo: "Formal demais para mensagem fria." },
  { termo: "alavancar", tipo: "PALAVRA", substituicao: "aumentar", motivo: "Jargão." },
  { termo: "solução inovadora", tipo: "FRASE", motivo: "Vazio; diga o que faz." },
  { termo: "no mundo atual", tipo: "FRASE", motivo: "Clichê de texto gerado." },
  { termo: "imperdível", tipo: "PALAVRA", motivo: "Cara de spam." },
  { termo: "parceria de sucesso", tipo: "FRASE", motivo: "Clichê." },
  { termo: "—", tipo: "FRASE", substituicao: ",", motivo: "Travessão longo denuncia texto de IA." },
  { termo: ";", tipo: "FRASE", substituicao: ",", motivo: "Ponto e vírgula não combina com o tom natural do WhatsApp." },
  { termo: "\\bgr[aá]tis\\b.*\\bgr[aá]tis\\b", tipo: "REGEX", motivo: "\"Grátis\" repetido cai no filtro de spam." },
  { termo: "Nunca mande mais de 3 linhas na primeira mensagem.", tipo: "REGRA", motivo: "Mensagem fria longa não é lida." },
  { termo: "Nunca prometa resultado com número (\"dobre suas vendas\").", tipo: "REGRA", motivo: "Promessa que você não controla." },
];
