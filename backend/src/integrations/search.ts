
import { ativo } from "@/backend/config/app";
import { fetchIntegracao } from "@/backend/http/endpointFetch";
import { lerNdjson } from "@/backend/integrations/ndjson";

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

export type EventoBuscaMaps =
  | { tipo: "status"; mensagem: string }
  | { tipo: "lead"; lugar: Lugar; encontrados: number; alvo: number; candidatosVerificados: number }
  | { tipo: "progresso"; encontrados: number; alvo: number; candidatosVerificados: number }
  | { tipo: "fim"; lugaresEncontrados: number; parcial: boolean; candidatosVerificados: number; motivoParcial?: RespostaBuscaMaps["motivoParcial"] };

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
    r = await fetchIntegracao(`${base}${caminho}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-busca-token": token },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(240_000),
      cache: "no-store",
    }, true);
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

async function chamarAoVivo(
  caminho: string,
  corpo: unknown,
  aoEvento: (evento: EventoBuscaMaps) => void | Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  const cfg = await ativo("busca");
  const base = String(cfg?.valores.url || process.env.BUSCA_URL || "").replace(/\/+$/, "");
  const token = String(cfg?.valores.token || process.env.BUSCA_TOKEN || "");
  if (!base) throw new BuscaErro("sem_configuracao", "O serviço Busca não está configurado. Ligue em Conexões → Busca.", 503);

  let r: Response;
  try {
    r = await fetchIntegracao(`${base}${caminho}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/x-ndjson",
        "x-busca-token": token,
      },
      body: JSON.stringify(corpo),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(240_000)]) : AbortSignal.timeout(240_000),
      cache: "no-store",
    }, true);
  } catch {
    throw new BuscaErro("fora_do_ar", `O serviço Busca não respondeu em ${base}. Ele está rodando? (npm run tudo, ou npm start em servicos/busca)`, 503);
  }

  if (!r.ok) {
    const dados = (await r.json().catch(() => ({}))) as { motivo?: string; detalhe?: string };
    const motivo = dados.motivo ?? `http_${r.status}`;
    throw new BuscaErro(motivo, EXPLICA[motivo] ?? dados.detalhe ?? `O serviço Busca respondeu ${r.status}.`, r.status === 429 ? 429 : 502);
  }

  // Compatibilidade temporária caso o serviço ainda esteja numa versão sem streaming.
  if (!r.headers.get("content-type")?.includes("application/x-ndjson")) {
    const dados = (await r.json().catch(() => null)) as (RespostaBuscaMaps & { lugares?: Lugar[] }) | null;
    if (!dados) throw new BuscaErro("resposta_invalida", "O serviço Busca devolveu uma resposta inválida.");
    for (let indice = 0; indice < (dados.lugares ?? []).length; indice += 1) {
      await aoEvento({ tipo: "lead", lugar: dados.lugares![indice], encontrados: indice + 1, alvo: dados.lugares!.length, candidatosVerificados: dados.candidatosVerificados ?? indice + 1 });
    }
    await aoEvento({ tipo: "fim", lugaresEncontrados: dados.lugares?.length ?? 0, parcial: dados.parcial, candidatosVerificados: dados.candidatosVerificados ?? 0, motivoParcial: dados.motivoParcial });
    return;
  }

  if (!r.body) throw new BuscaErro("resposta_invalida", "O serviço Busca encerrou o fluxo antes de devolver resultados.");
  let terminou = false;
  await lerNdjson<Record<string, unknown>>(r.body, async (evento) => {
    if (evento.tipo === "erro") {
      const motivo = typeof evento.motivo === "string" ? evento.motivo : "erro_interno";
      const detalhe = typeof evento.detalhe === "string" ? evento.detalhe : undefined;
      throw new BuscaErro(motivo, EXPLICA[motivo] ?? detalhe ?? "A busca foi interrompida. Tente novamente.");
    }
    if (evento.tipo === "status" && typeof evento.mensagem === "string") {
      await aoEvento({ tipo: "status", mensagem: evento.mensagem });
    } else if (evento.tipo === "lead" && evento.lugar && typeof evento.lugar === "object") {
      await aoEvento({
        tipo: "lead",
        lugar: evento.lugar as Lugar,
        encontrados: Number(evento.encontrados) || 0,
        alvo: Number(evento.alvo) || 0,
        candidatosVerificados: Number(evento.candidatosVerificados) || 0,
      });
    } else if (evento.tipo === "progresso") {
      await aoEvento({
        tipo: "progresso",
        encontrados: Number(evento.encontrados) || 0,
        alvo: Number(evento.alvo) || 0,
        candidatosVerificados: Number(evento.candidatosVerificados) || 0,
      });
    } else if (evento.tipo === "fim") {
      terminou = true;
      await aoEvento({
        tipo: "fim",
        lugaresEncontrados: Number(evento.lugaresEncontrados) || 0,
        parcial: evento.parcial === true,
        candidatosVerificados: Number(evento.candidatosVerificados) || 0,
        motivoParcial: typeof evento.motivoParcial === "string" ? evento.motivoParcial as RespostaBuscaMaps["motivoParcial"] : undefined,
      });
    }
  });
  if (!terminou) throw new BuscaErro("resposta_incompleta", "A busca foi encerrada antes de concluir. Os resultados que já chegaram foram mantidos.");
}

/** Um negócio pelo nome (ex.: "Marcenaria Tavares", "Campinas"). */
export const buscarPorNome = (nome: string, cidade: string) => chamar("/buscar", { nome, cidade });

/** Vários negócios de um tipo numa cidade, pulando os que já estão na esteira. */
export const buscarPorTipo = (tipo: string, cidade: string, limite: number, excluir: string[] = [], semSite = false) =>
  chamar("/vizinhos", { tipo, cidade, limite, semSite, excluir: excluir.slice(0, 2_000) });

export const buscarPorNomeAoVivo = (nome: string, cidade: string, aoEvento: (evento: EventoBuscaMaps) => void | Promise<void>, signal?: AbortSignal) =>
  chamarAoVivo("/buscar", { nome, cidade }, aoEvento, signal);

export const buscarPorTipoAoVivo = (tipo: string, cidade: string, limite: number, excluir: string[] = [], semSite = false, aoEvento: (evento: EventoBuscaMaps) => void | Promise<void>, signal?: AbortSignal) =>
  chamarAoVivo("/vizinhos", { tipo, cidade, limite, semSite, excluir: excluir.slice(0, 2_000) }, aoEvento, signal);

export async function testarBusca(url: string, token: string) {
  try {
    const saude = await fetchIntegracao(`${url.replace(/\/+$/, "")}/saude`, { signal: AbortSignal.timeout(4000) }, true);
    if (!saude.ok) return { ok: false, mensagem: `Respondeu ${saude.status}.` };
    const auth = await fetchIntegracao(`${url.replace(/\/+$/, "")}/nada`, { method: "POST", headers: { "x-busca-token": token }, signal: AbortSignal.timeout(4000) }, true);
    if (auth.status === 401) return { ok: false, mensagem: "Está no ar, mas o token não confere." };
    return { ok: true, mensagem: "Serviço Busca no ar e token correto." };
  } catch {
    return { ok: false, mensagem: `Nada respondendo em ${url}.` };
  }
}
