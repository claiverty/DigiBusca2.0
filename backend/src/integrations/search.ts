
import { ativo } from "@/backend/config/app";

/** Lugar devolvido pelo serviço de busca. */
export type Lugar = {
  placeId: string | null;
  nome: string;
  endereco: string | null;
  nota: number | null;
  totalAvaliacoes: number | null;
  site: string | null;
  telefone: string | null;
  linkMaps: string | null;
  categoria: string | null;
};

export type RespostaBuscaMaps = {
  lugares: Lugar[];
  parcial: boolean;
  candidatosVerificados?: number;
  motivoParcial?: "fim_da_lista" | "lista_sem_novos" | "limite_tempo" | "sem_resultados";
};

export class BuscaErro extends Error {
  constructor(
    readonly motivo: string,
    mensagem: string,
    readonly status = 502,
  ) {
    super(mensagem);
  }
}

const EXPLICA: Record<string, string> = {
  captcha: "O Google pediu verificação humana. Abra a janela do Chromium do serviço Busca e resolva o captcha.",
  acao_manual: "O Google Maps pediu uma ação manual na janela do serviço Busca.",
  limite_por_hora: "O limite de buscas por hora do serviço Busca foi atingido. Espere um pouco.",
  timeout: "A busca demorou demais. Tente de novo.",
  resultados_nao_carregaram: "O Google Maps não terminou de carregar os resultados. Tente novamente.",
  nao_autorizado: "Token da Busca incorreto. Confira em Conexões → Busca.",
};

async function chamar(caminho: string, corpo: unknown): Promise<RespostaBuscaMaps> {
  const cfg = await ativo("busca");
  const base = String(cfg?.valores.url || process.env.BUSCA_URL || "").replace(/\/+$/, "");
  const token = String(cfg?.valores.token || process.env.BUSCA_TOKEN || "");
  if (!base) throw new BuscaErro("sem_configuracao", "O serviço Busca não está configurado. Ligue em Conexões → Busca.", 503);
  let r: Response;
  try {
    r = await fetch(`${base}${caminho}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-busca-token": token },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(240_000),
      cache: "no-store",
    });
  } catch {
    throw new BuscaErro("fora_do_ar", `O serviço Busca não respondeu em ${base}. Ele está rodando? (npm run tudo, ou npm start em servicos/busca)`, 503);
  }
  const dados = (await r.json().catch(() => ({}))) as {
    lugares?: Lugar[];
    motivo?: string;
    detalhe?: string;
    parcial?: boolean;
    candidatosVerificados?: number;
    motivoParcial?: RespostaBuscaMaps["motivoParcial"];
  };
  if (!r.ok) {
    const motivo = dados.motivo ?? `http_${r.status}`;
    throw new BuscaErro(motivo, EXPLICA[motivo] ?? dados.detalhe ?? `O serviço Busca respondeu ${r.status}.`, r.status === 429 ? 429 : 502);
  }
  return {
    lugares: dados.lugares ?? [],
    parcial: dados.parcial === true,
    candidatosVerificados: dados.candidatosVerificados,
    motivoParcial: dados.motivoParcial,
  };
}

/** Um negócio pelo nome (ex.: "Marcenaria Tavares", "Campinas"). */
export const buscarPorNome = (nome: string, cidade: string) => chamar("/buscar", { nome, cidade });

/** Vários negócios de um tipo numa cidade, pulando os que já estão na esteira. */
export const buscarPorTipo = (tipo: string, cidade: string, limite: number, excluir: string[] = [], semSite = false) =>
  chamar("/vizinhos", { tipo, cidade, limite, semSite, excluir: excluir.slice(0, 2_000) });

export async function testarBusca(url: string, token: string) {
  try {
    const saude = await fetch(`${url.replace(/\/+$/, "")}/saude`, { signal: AbortSignal.timeout(4000) });
    if (!saude.ok) return { ok: false, mensagem: `Respondeu ${saude.status}.` };
    const auth = await fetch(`${url.replace(/\/+$/, "")}/nada`, { method: "POST", headers: { "x-busca-token": token }, signal: AbortSignal.timeout(4000) });
    if (auth.status === 401) return { ok: false, mensagem: "Está no ar, mas o token não confere." };
    return { ok: true, mensagem: "Serviço Busca no ar e token correto." };
  } catch {
    return { ok: false, mensagem: `Nada respondendo em ${url}.` };
  }
}
