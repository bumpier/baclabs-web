import { DEFAULT_BRAND } from "@/brands/types";
import { dayKeysBetween } from "@/lib/saleTime";

/**
 * Ad spend for /admin/finance: what Meta and Google charged, typed in from
 * their own reports (AdSpend rows, app/admin/finance/ad-spend-actions.ts).
 *
 * An entry covers one UK day or a run of days. A run is spread evenly over
 * its days, the odd pennies on the earliest, so a week's or a month's
 * figure still sits against each day's takings and a range that cuts
 * through an entry takes only its share. Pure, for scripts/test-finance.ts.
 */

export const AD_PLATFORMS = [
  { id: "meta", label: "Meta Ads" },
  { id: "google", label: "Google Ads" },
] as const;

export type AdPlatform = (typeof AD_PLATFORMS)[number]["id"];

export const isAdPlatform = (v: unknown): v is AdPlatform => AD_PLATFORMS.some((p) => p.id === v);

export const adPlatformLabel = (id: string) => AD_PLATFORMS.find((p) => p.id === id)?.label ?? id;

/** The longest run one entry may cover: a year. */
export const MAX_AD_SPEND_DAYS = 366;

export interface AdSpendEntry {
  platform: string;
  brand: string;
  fromDay: string;
  toDay: string;
  amountMinor: number;
}

export type AdSpendByPlatform = Record<AdPlatform, number>;

export const noAdSpend = (): AdSpendByPlatform => ({ meta: 0, google: 0 });

export const adSpendTotal = (a: AdSpendByPlatform) => a.meta + a.google;

/** Each day's share of an entry: evenly, the odd pennies on the earliest days. */
export function spreadEntry(entry: AdSpendEntry): Map<string, number> {
  const days = dayKeysBetween(entry.fromDay, entry.toDay);
  const out = new Map<string, number>();
  if (days.length === 0) return out;
  const base = Math.floor(entry.amountMinor / days.length);
  const odd = entry.amountMinor - base * days.length;
  days.forEach((day, i) => out.set(day, base + (i < odd ? 1 : 0)));
  return out;
}

/** Ad spend by UK day and platform, for the days `from` to `to` only. */
export function adSpendByDay(
  entries: readonly AdSpendEntry[],
  from: string,
  to: string
): Map<string, AdSpendByPlatform> {
  const byDay = new Map<string, AdSpendByPlatform>();
  for (const e of entries) {
    if (!isAdPlatform(e.platform) || e.toDay < from || e.fromDay > to) continue;
    for (const [day, minor] of spreadEntry(e)) {
      if (day < from || day > to) continue;
      const line = byDay.get(day) ?? noAdSpend();
      line[e.platform] += minor;
      byDay.set(day, line);
    }
  }
  return byDay;
}

/** The ad spend on the days `from` to `to` of an adSpendByDay map. */
export function adSpendBetween(byDay: ReadonlyMap<string, AdSpendByPlatform>, from: string, to: string): AdSpendByPlatform {
  const sum = noAdSpend();
  for (const [day, line] of byDay) {
    if (day < from || day > to) continue;
    sum.meta += line.meta;
    sum.google += line.google;
  }
  return sum;
}

/** How much of one entry falls on the days `from` to `to`. */
export function entryShareBetween(entry: AdSpendEntry, from: string, to: string): number {
  let sum = 0;
  for (const [day, minor] of spreadEntry(entry)) if (day >= from && day <= to) sum += minor;
  return sum;
}

/**
 * Ad spend on the days `from` to `to`, one figure for each of `brandIds`. A
 * brand not in the list counts as BacLab's, as brandMix() counts its orders.
 */
export function adSpendByBrand(
  entries: readonly AdSpendEntry[],
  brandIds: readonly string[],
  from: string,
  to: string
): Map<string, number> {
  const byBrand = new Map<string, number>(brandIds.map((id) => [id, 0]));
  for (const e of entries) {
    if (!isAdPlatform(e.platform)) continue;
    const id = byBrand.has(e.brand) ? e.brand : DEFAULT_BRAND;
    byBrand.set(id, (byBrand.get(id) ?? 0) + entryShareBetween(e, from, to));
  }
  return byBrand;
}
