/** Percorre os resultados do Google Maps até atingir a meta ou encontrar um limite real. */
import type { Page } from "playwright";
import { mapsBrowser } from "./maps/browserManager";
import { extractVisibleBusinessData, externalIdFromUrl } from "./maps/parser";
import { acceptNormalConsent, actionRequiredReason, findResultsFeed, getResultCards } from "./maps/selectors";
import { decidirLoteSeguinte, type MotivoParcialBusca } from "./searchProgress";
import { MapsActionRequired, type MapsLead } from "./maps/types";

export type CollectInput = {
  sessionId: string;
  termo: string;
  cidade: string;
  target: number;
  semSite?: boolean;
  excludedPlaceIds?: readonly string[];
  isCancelled: () => boolean;
  onLead?: (lead: MapsLead, progresso: ProgressoColeta) => void | Promise<void>;
  onProgress?: (progresso: ProgressoColeta) => void | Promise<void>;
};

export type ProgressoColeta = { encontrados: number; alvo: number; candidatosVerificados: number };

export type CollectResult = {
  leads: MapsLead[];
  completa: boolean;
  candidatosVerificados: number;
  motivoParcial?: MotivoParcialBusca | "sem_resultados";
};

export class MapsSearchLoadError extends Error {
  constructor() {
    super("O Google Maps não terminou de carregar os resultados. Tente novamente.");
    this.name = "MapsSearchLoadError";
  }
}

const NOT_FOUND = /O Google Maps não encontrou|não encontrou resultados|Google Maps can't find|No results found/i;
const END_OF_LIST = /Você chegou ao fim da lista|You've reached the end of the list/i;
const pause = (page: Page, min: number, max: number) => page.waitForTimeout(min + Math.random() * (max - min));

async function checkBlocked(page: Page) {
  const reason = await actionRequiredReason(page);
  if (reason) throw new MapsActionRequired(reason);
}

type ResultadoPagina = "place" | "list" | "empty" | "loading_timeout";

/** Espera um lugar, uma lista ou a mensagem explícita de que a busca não teve resultados. */
async function waitForOutcome(page: Page, input: CollectInput, timeout = 35_000): Promise<ResultadoPagina> {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline && !input.isCancelled()) {
    if (page.url().includes("/maps/place/") && await page.locator("h1").first().isVisible().catch(() => false)) return "place";

    const feed = await findResultsFeed(page);
    const cards = await getResultCards(page, feed).count();
    if (cards && (!feed || await feed.isVisible().catch(() => false))) return "list";

    const text = await page.locator("body").innerText({ timeout: 2_000 }).catch(() => "");
    if (NOT_FOUND.test(text)) return "empty";
    await page.waitForTimeout(500);
  }
  return "loading_timeout";
}

async function readPlace(page: Page, input: CollectInput, mapsUrl: string) {
  await page.locator("h1").first().waitFor({ state: "visible", timeout: 15_000 }).catch(() => undefined);
  return extractVisibleBusinessData(page, { segment: input.termo, locality: input.cidade, country: "BR", mapsUrl });
}

type GrupoLinks = { urls: string[]; fimDaLista: boolean; listaParada: boolean };

/** Coleta todos os cartões carregados; se não houver novos, rola até carregar mais ou confirmar que a lista parou. */
async function collectAvailableLinks(page: Page, input: CollectInput, vistos: Set<string>): Promise<GrupoLinks> {
  const links = new Map<string, string>();
  let semNovos = 0;

  while (!input.isCancelled()) {
    const feed = await findResultsFeed(page);
    const scroller = feed ?? page.locator("body");

    const hrefs = await getResultCards(page, feed).evaluateAll(nodes => nodes.map(n => (n as HTMLAnchorElement).href));
    for (const href of hrefs) {
      if (!href.includes("/maps/place/")) continue;
      const url = href.split("&")[0];
      const placeId = externalIdFromUrl(url);
      const chave = placeId ?? url;
      if (vistos.has(chave) || links.has(chave)) continue;
      links.set(chave, url);
      vistos.add(chave);
    }

    const textoFinal = (await scroller.innerText().catch(() => "")).slice(-3_000);
    const fimDaLista = END_OF_LIST.test(textoFinal);
    if (links.size) return { urls: [...links.values()], fimDaLista, listaParada: false };
    if (fimDaLista) return { urls: [], fimDaLista: true, listaParada: false };

    semNovos++;
    if (semNovos >= 15) return { urls: [], fimDaLista: false, listaParada: true };

    await scroller.evaluate(el => el.scrollBy(0, Math.max(500, el.clientHeight * 0.85)));
    await pause(page, 900, 1_600);
  }

  return { urls: [...links.values()], fimDaLista: false, listaParada: false };
}

async function openSearch(page: Page, input: CollectInput): Promise<ResultadoPagina> {
  const consultas = [
    {
      query: `${input.termo} em ${input.cidade}`,
      url: `https://www.google.com/maps/search/${encodeURIComponent(`${input.termo} em ${input.cidade}`)}?hl=pt-BR`,
    },
    {
      query: `${input.termo}, ${input.cidade}`,
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${input.termo}, ${input.cidade}`)}&hl=pt-BR`,
    },
  ];

  let ultimoResultado: ResultadoPagina = "loading_timeout";
  for (const consulta of consultas) {
    try {
      await page.goto(consulta.url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    } catch {
      if (input.isCancelled()) return "loading_timeout";
      ultimoResultado = "loading_timeout";
      continue;
    }
    await acceptNormalConsent(page);
    await checkBlocked(page);
    console.log(`[busca] consulta: ${consulta.query}`);
    ultimoResultado = await waitForOutcome(page, input);
    await checkBlocked(page);
    if (ultimoResultado === "list" || ultimoResultado === "place") return ultimoResultado;
    if (input.isCancelled()) return "loading_timeout";
  }
  return ultimoResultado;
}

export async function collectPlaces(input: CollectInput): Promise<CollectResult> {
  const started = Date.now();
  const log = (step: string) => console.log(`[busca] ${((Date.now() - started) / 1000).toFixed(1)}s ${step}`);
  const page = await mapsBrowser.page(input.sessionId);
  let detailPage: Page | undefined;
  let retain = false;
  page.setDefaultTimeout(4_000);
  log("navegador pronto");

  try {
    const outcome = await openSearch(page, input);
    log(`resultado: ${outcome}`);

    if (outcome === "loading_timeout") throw new MapsSearchLoadError();
    if (outcome === "empty") return { leads: [], completa: false, candidatosVerificados: 0, motivoParcial: "sem_resultados" };
    if (outcome === "place") {
      const lead = await readPlace(page, input, page.url());
      const leads = lead && (!input.semSite || !lead.website) ? [lead] : [];
      const progresso = { encontrados: leads.length, alvo: input.target, candidatosVerificados: 1 };
      if (leads[0]) await input.onLead?.(leads[0], progresso);
      await input.onProgress?.(progresso);
      return {
        leads,
        completa: leads.length >= input.target,
        candidatosVerificados: 1,
        ...(leads.length < input.target ? { motivoParcial: "fim_da_lista" as const } : {}),
      };
    }

    // Mantém a lista aberta e navega pelos detalhes em outra aba para continuar rolando os resultados.
    detailPage = await page.context().newPage();
    detailPage.setDefaultTimeout(4_000);

    const leads: MapsLead[] = [];
    const vistos = new Set(input.excludedPlaceIds ?? []);
    let candidatosVerificados = 0;
    let gruposProcessados = 0;
    let motivoParcial: MotivoParcialBusca | undefined;
    let fimDaLista = false;
    let listaParada = false;

    while (leads.length < input.target && !input.isCancelled()) {
      const grupo = await collectAvailableLinks(page, input, vistos);
      gruposProcessados++;
      fimDaLista = grupo.fimDaLista;
      listaParada = grupo.listaParada;
      log(`grupo ${gruposProcessados}: ${grupo.urls.length} candidatos carregados`);

      for (const url of grupo.urls) {
        if (leads.length >= input.target || input.isCancelled()) break;
        await pause(detailPage, 800, 2_000);
        const response = await detailPage.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 }).catch(() => null);
        await checkBlocked(detailPage);
        candidatosVerificados++;
        let lead: MapsLead | null = null;
        if (response) {
          lead = await readPlace(detailPage, input, url);
          if (lead && (!input.semSite || !lead.website)) {
            leads.push(lead);
            await input.onLead?.(lead, { encontrados: leads.length, alvo: input.target, candidatosVerificados });
          }
        }
        await input.onProgress?.({ encontrados: leads.length, alvo: input.target, candidatosVerificados });
        log(`progresso: ${leads.length}/${input.target} leads · ${candidatosVerificados} candidatos verificados`);
      }

      const decisao = decidirLoteSeguinte({
        encontrados: leads.length,
        alvo: input.target,
        fimDaLista,
        listaParada,
        tempoEsgotado: input.isCancelled(),
      });
      if (decisao === "alvo_atingido") {
        motivoParcial = undefined;
        break;
      }
      if (decisao !== "continuar") {
        motivoParcial = decisao;
        break;
      }
    }

    if (leads.length < input.target && !motivoParcial) {
      motivoParcial = input.isCancelled() ? "limite_tempo" : undefined;
    }

    const completa = leads.length >= input.target;
    log(completa ? `meta concluída: ${leads.length}/${input.target}` : `busca parcial: ${leads.length}/${input.target} (${motivoParcial ?? "sem novos candidatos"})`);
    return {
      leads: leads.slice(0, input.target),
      completa,
      candidatosVerificados,
      ...(!completa && motivoParcial ? { motivoParcial } : {}),
    };
  } catch (error) {
    if (error instanceof MapsActionRequired) {
      retain = true;
      // Se o desafio apareceu na aba de detalhes, deixa-o aberto na janela que o operador já sabe acessar.
      if (detailPage && !detailPage.isClosed()) {
        const blockedUrl = detailPage.url();
        await page.goto(blockedUrl, { waitUntil: "domcontentloaded", timeout: 15_000 }).catch(() => undefined);
        await checkBlocked(page).catch(() => undefined);
      }
    }
    throw error;
  } finally {
    await detailPage?.close().catch(() => undefined);
    await mapsBrowser.release(input.sessionId, page, retain);
  }
}
