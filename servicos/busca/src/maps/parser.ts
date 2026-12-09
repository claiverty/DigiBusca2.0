import type { Page } from "playwright";
import type { MapsLead, MapsFilters } from "./types";

function clean(value?: string | null) { return value?.replace(/^[^:]+:\s*/, "").trim() || undefined; }
function number(text?: string) { if (!text) return undefined; const value = Number(text.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")); return Number.isFinite(value) ? value : undefined; }
export function externalIdFromUrl(url: string) { return url.match(/!1s([^!/?]+)/)?.[1] || url.match(/place\/[^/]+\/data=.*!1s([^!]+)/)?.[1]; }

export async function extractVisibleBusinessData(page: Page, base: { segment: string; locality: string; region?: string | null; country: string; mapsUrl: string }): Promise<MapsLead | null> {
  const title = await page.locator("h1").first().textContent().catch(() => null);
  if (!title?.trim()) return null;
  const labels = await page.locator("button[aria-label], a[aria-label]").evaluateAll(
    (items) => items.map((item) => item.getAttribute("aria-label") ?? ""),
  );
  const address = clean(labels.find((label) => /^(Endereço|Address):/i.test(label)));
  const phone = clean(labels.find((label) => /^(Telefone|Phone):/i.test(label)));
  const website = await page.locator('a[data-item-id="authority"], a[aria-label^="Site:" i], a[aria-label^="Website:" i]').evaluateAll(
    (items) => items[0]?.getAttribute("href") || undefined,
  );
  const body = (await page.locator("body").evaluate((element) => (
    (element.querySelector("main") ?? element) as HTMLElement
  ).innerText)).slice(0, 12000);
  const ratingMatch = body.match(/(?:^|\n)([1-5][,.]\d)\s*(?:\n|\()/);
  const reviewsMatch = body.match(/([\d.]+)\s+(?:avaliações|reviews)/i);
  const category = await page.locator('button[jsaction*="category"], [aria-label*="Categoria" i]').evaluateAll((items) => items[0]?.textContent || undefined);
  const mapsUrl = page.url().includes("/maps/place/") ? page.url() : base.mapsUrl;
  return { companyName: title.trim(), segment: base.segment, locality: base.locality, region: base.region || undefined, country: base.country, phone, website, address, rating: number(ratingMatch?.[1]), reviewsCount: number(reviewsMatch?.[1]), externalSource: "google-maps-browser", externalId: externalIdFromUrl(mapsUrl), mapsUrl, category: category?.trim(), operational: !/Fechado permanentemente|Permanently closed/i.test(body) };
}

export function matchesFilters(lead: MapsLead, filters: MapsFilters) {
  return (!filters.hasPhone || Boolean(lead.phone)) && (filters.website === "any" || (filters.website === "yes") === Boolean(lead.website)) && (lead.rating || 0) >= filters.minRating && (lead.reviewsCount || 0) >= filters.minReviews && (!filters.operational || lead.operational !== false);
}
