import { luxuryProfile } from "@/brands/luxury/profile";
import { storefrontView } from "@/lib/commerce/storefront";

/**
 * This brand's site settings, shared by its layout and its metadata routes.
 * Everything under app/luxury/ is this brand's alone: it is reached only
 * through the host rewrite in middleware.ts, and never imports BacLab's
 * components, config or stylesheet.
 */
export const brand = luxuryProfile();

/**
 * TODO(launch): true once the brand is live. Until then robots.txt
 * disallows everything and every page is noindex.
 */
export const LIVE = false;

/**
 * The one-line summary: root metadata, the Open Graph card and llms.txt.
 * Delivery in the catalogue's own words (next day, on every order, at no
 * charge: brands/luxury/catalogue.ts).
 */
export const DESCRIPTION = `10ml bacteriostatic water from ${brand.name}, in sealed glass vials, with next-day delivery included on every order. Supplied as a laboratory reagent.`;

/** Every public page, for the sitemap. Not the order confirmation: it is per order, and noindex. */
export const PAGES: readonly string[] = ["/", "/contact", "/terms", "/privacy", "/returns", "/disclaimer"];

/**
 * The catalogue as the browser sees it (lib/commerce/storefront.ts), built
 * with the pages: the root layout hands it to the basket, and the buy
 * section reads it from there.
 */
export const STOREFRONT = storefrontView(brand);

/**
 * The Christmas Sale while the packs' offer runs (brands/luxury/catalogue.ts),
 * read when a page renders so it ends by the clock with the prices: its
 * name, its last day in UK time, and the most a pack saves. null otherwise.
 */
export function christmasSale(now: Date = new Date()): { lastDay: string; upToMinor: number; upToPercent: number } | null {
  const on = storefrontView(brand, now).packs.filter((p) => p.available && p.wasMinor !== null && p.offer);
  if (on.length === 0) return null;
  const endsAt = on[0]!.offer!.endsAt;
  return {
    lastDay: offerLastDay(endsAt),
    upToMinor: Math.max(...on.map((p) => p.wasMinor! - p.priceMinor)),
    upToPercent: Math.max(...on.map((p) => Math.floor(((p.wasMinor! - p.priceMinor) / p.wasMinor!) * 100))),
  };
}

/** An offer's last day, in UK time ("1 January"): the day before the instant it ends. */
export function offerLastDay(endsAt: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" }).format(
    new Date(Date.parse(endsAt) - 1)
  );
}

/**
 * The basket's localStorage key. Each brand's domain has its own storage, so
 * it needs no brand in it; bump the suffix to drop every stored basket.
 */
export const BASKET_KEY = "basket-v1";

/** The contact form's trade topic, in this brand's words; null offers none (lib/commerce/contact.ts). */
export const TRADE_TOPIC: { label: string; hint?: string } | null = null;
