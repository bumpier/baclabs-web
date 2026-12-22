import { brand } from "@/config/brand";
import {
  BUNDLES,
  DELIVERY,
  DELIVERY_OPTIONS,
  PRODUCT,
  deliveryChoiceEnabled,
  formatMinorShort,
  nextDayOffered,
  perVialMinor,
} from "@/config/funnel";

/**
 * The buyer's two questions, answered in full sentences: where to buy BAC
 * water in the UK, and what it costs. One source for the home page's answer
 * block and for the FAQ (visible list and FAQPage JSON-LD), so the two cannot
 * quote different prices.
 *
 * Why they exist (Search Console and the Google UK results, 22 Dec 2026):
 * every page that outranks the home page for "bac water uk" answers these in
 * plain words on the page, and the home page did not. It said "BAC water"
 * three times in 2,100 words.
 *
 * Rules, as everywhere on this site: every figure is read from config, the
 * preservative is never named, the product is a laboratory and research
 * diluent, and no price superlative appears here. These strings reach
 * structured data, where the "cheapest" claim must never go.
 */

const SINGLE = BUNDLES.reduce((a, b) => (b.vials < a.vials ? b : a));
const LARGEST = BUNDLES.reduce((a, b) => (b.vials > a.vials ? b : a));
const LOWEST_PER_VIAL = Math.min(...BUNDLES.map(perVialMinor));

/** "5 for £16.50 (£3.30 a vial), 10 for £29 (£2.90 a vial), …" */
function packPriceList(): string {
  return BUNDLES.filter((b) => b.vials > 1)
    .map((b) => `${b.vials} for ${formatMinorShort(b.priceMinor)} (${formatMinorShort(perVialMinor(b))} a vial)`)
    .join(", ");
}

/**
 * "UK delivery is £3.90 by Royal Mail Tracked 48 or £5 next day, and next-day
 * delivery is free on orders of £40 or more." Falls back to the one-line
 * delivery note while customers cannot choose an option.
 */
export function deliveryCostSentence(): string {
  if (!deliveryChoiceEnabled() || DELIVERY.mode === "unknown") return DELIVERY.note;
  const parts = DELIVERY_OPTIONS.map((o) =>
    o.id === "next_day"
      ? `${formatMinorShort(o.priceMinor)} next day`
      : `${formatMinorShort(o.priceMinor)} by ${o.carrier}`
  );
  const free =
    DELIVERY.mode === "threshold" && DELIVERY.freeFromMinor !== null && nextDayOffered()
      ? `, and next-day delivery is free on orders of ${formatMinorShort(DELIVERY.freeFromMinor)} or more`
      : "";
  return `UK delivery is ${parts.join(" or ")}${free}.`;
}

/** The first sentence of the dispatch line: "Orders placed by 2pm on a working day are dispatched the same day." */
export function sameDayDispatchSentence(): string {
  if (!DELIVERY.dispatchLine) return "";
  return `${DELIVERY.dispatchLine.split(". ")[0].replace(/\.$/, "")}.`;
}

/** "How much does BAC water cost in the UK?" */
export function priceAnswer(): string {
  return `A single ${PRODUCT.size} of BAC water is ${formatMinorShort(SINGLE.priceMinor)} at ${brand.name}. Packs cost less per vial: ${packPriceList()}. ${deliveryCostSentence()}`;
}

/** "Where can I buy BAC water in the UK?" */
export function whereToBuyAnswer(): string {
  const dispatch = sameDayDispatchSentence();
  return `${brand.name} sells BAC water (bacteriostatic water) online, in sealed ${PRODUCT.size}s held in UK stock and delivered to UK addresses. You can buy a single vial for ${formatMinorShort(SINGLE.priceMinor)} or a pack of up to ${LARGEST.vials} vials, down to ${formatMinorShort(LOWEST_PER_VIAL)} a vial.${dispatch ? ` ${dispatch}` : ""} It is sold as a laboratory and research diluent.`;
}

/** The figures the home page's answer block sets out one by one. */
export const BUYING_FIGURES = {
  single: formatMinorShort(SINGLE.priceMinor),
  lowestPerVial: formatMinorShort(LOWEST_PER_VIAL),
  largestVials: LARGEST.vials,
} as const;
