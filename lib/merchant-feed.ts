import { brand } from "@/config/brand";
import {
  BUNDLES,
  DELIVERY,
  PRODUCT,
  PRODUCT_IMAGES,
  STOCK_LEVEL,
  VIAL_ML,
  deliveryMinorFor,
  deliveryOptionsFor,
  type Bundle,
  type DeliveryOptionId,
} from "@/config/funnel";
import { PACK_PAGES, bundleForPack, packPath, type PackPage } from "@/config/products";
import { packLabel } from "@/lib/pack-metrics";

/**
 * The Google Merchant Center product feed (30 Nov 2026): one item per pack
 * page, served at /feeds/google.xml (app/feeds/google.xml/route.ts).
 *
 * WHAT IS IN IT, AND WHAT IS NOT. The items are the pack pages in
 * config/products.ts and nothing else. The Lab Kit and the Starter Kit are
 * NOT products here and must never become ones: a kit of syringes and
 * needles listed beside the vial is what an ad review reads as a medicine.
 * There is no code path that adds them, and scripts/test-merchant-feed.ts
 * fails if their SKUs or their words ever appear.
 *
 * EVERY VALUE IS THE PAGE'S OWN. Google checks a feed against the landing
 * page it links to and disapproves an item whose price, availability or
 * delivery charge disagrees with it. So the id is the SKU in the page's
 * structured data, the price is the bundle's, the availability is the same
 * STOCK_LEVEL test the page makes, the delivery charges are the ones the
 * checkout offers for an order of that value, and the description is the
 * page's meta description. Nothing numeric is typed in this file.
 *
 * Pure: no request, no database. The route passes the origin in.
 */

/** Google's taxonomy: Business & Industrial > Science & Laboratory > Laboratory Chemicals. */
export const GOOGLE_PRODUCT_CATEGORY = "3002";

/** The shop's own category path, for bidding and reporting in Google Ads. */
export const PRODUCT_TYPE = "Laboratory Chemicals > Diluents > Bacteriostatic Water";

/**
 * Working days in transit for an option the config describes only in words.
 * Standard's figures are DELIVERY.transitDays; next day is one working day
 * by definition of the service.
 */
const TRANSIT_DAYS: Partial<Record<DeliveryOptionId, [number, number]>> = { next_day: [1, 1] };

export interface FeedShipping {
  /** The service as checkout names it: "Standard", "Next day". */
  service: string;
  priceMinor: number;
  /** Working days from order to dispatch, [min, max]. */
  handlingDays: [number, number] | null;
  /** Working days from dispatch to arrival, [min, max]. */
  transitDays: [number, number] | null;
}

export interface FeedItem {
  id: string;
  title: string;
  description: string;
  link: string;
  imageLink: string | null;
  availability: "in_stock" | "out_of_stock";
  priceMinor: number;
  /** Vials in the pack. More than one makes it a multipack. */
  vials: number;
  /** Total volume, for the unit price: "50ml". */
  unitPricingMeasure: string;
  /** What the unit price is quoted per: one vial's volume, "10ml". */
  unitPricingBaseMeasure: string;
  shipping: FeedShipping[];
}

/**
 * The delivery charges for an order of this pack alone, as checkout would
 * offer them: every option while the customer chooses, the one quoted price
 * while they do not, nothing while delivery is not priced at all.
 */
export function feedShippingFor(bundle: Bundle): FeedShipping[] {
  if (DELIVERY.mode === "unknown") return [];
  const options = deliveryOptionsFor(bundle.priceMinor);
  if (options.length === 0) {
    return [
      {
        service: "Standard",
        priceMinor: deliveryMinorFor(bundle.priceMinor),
        handlingDays: DELIVERY.handlingDays,
        transitDays: DELIVERY.transitDays,
      },
    ];
  }
  return options.map(({ option, priceMinor }) => ({
    service: option.label,
    priceMinor,
    handlingDays: DELIVERY.handlingDays,
    transitDays: option.id === "standard" ? DELIVERY.transitDays : (TRANSIT_DAYS[option.id] ?? null),
  }));
}

/** One feed item for a pack page. `origin` has no trailing slash. */
export function feedItemFor(pack: PackPage, origin: string): FeedItem {
  const bundle = bundleForPack(pack);
  const image = PRODUCT_IMAGES[0];
  return {
    id: bundle.sku,
    // The landing page's own product name, with the brand in front. Both
    // names, because Shopping matches the title against the search and most
    // buyers type "bac water" (Search Console, 2026).
    title: `${brand.name} ${PRODUCT.name} (BAC Water), ${packLabel(bundle)}`,
    description: pack.metaDescription,
    link: `${origin}${packPath(pack)}`,
    imageLink: image ? `${origin}${image.src}` : null,
    availability: STOCK_LEVEL === null || STOCK_LEVEL > 0 ? "in_stock" : "out_of_stock",
    priceMinor: bundle.priceMinor,
    vials: bundle.vials,
    unitPricingMeasure: `${bundle.vials * VIAL_ML}ml`,
    unitPricingBaseMeasure: `${VIAL_ML}ml`,
    shipping: feedShippingFor(bundle),
  };
}

/** Every item in the feed, in ladder order. */
export function feedItems(origin: string): FeedItem[] {
  return PACK_PAGES.map((pack) => feedItemFor(pack, origin));
}

/** "5.99 GBP": the price format the feed specification asks for. */
export function feedPrice(minor: number): string {
  return `${(minor / 100).toFixed(2)} GBP`;
}

function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function shippingXml(s: FeedShipping): string {
  const lines = [
    "<g:country>GB</g:country>",
    `<g:service>${xml(s.service)}</g:service>`,
    `<g:price>${feedPrice(s.priceMinor)}</g:price>`,
  ];
  // Times only when both are known: Google needs handling and transit together.
  if (s.handlingDays && s.transitDays) {
    lines.push(
      `<g:min_handling_time>${s.handlingDays[0]}</g:min_handling_time>`,
      `<g:max_handling_time>${s.handlingDays[1]}</g:max_handling_time>`,
      `<g:min_transit_time>${s.transitDays[0]}</g:min_transit_time>`,
      `<g:max_transit_time>${s.transitDays[1]}</g:max_transit_time>`
    );
  }
  return `      <g:shipping>\n${lines.map((l) => `        ${l}`).join("\n")}\n      </g:shipping>`;
}

function itemXml(item: FeedItem): string {
  const lines = [
    `<g:id>${xml(item.id)}</g:id>`,
    `<g:title>${xml(item.title)}</g:title>`,
    `<g:description>${xml(item.description)}</g:description>`,
    `<g:link>${xml(item.link)}</g:link>`,
    ...(item.imageLink ? [`<g:image_link>${xml(item.imageLink)}</g:image_link>`] : []),
    `<g:availability>${item.availability}</g:availability>`,
    `<g:price>${feedPrice(item.priceMinor)}</g:price>`,
    "<g:condition>new</g:condition>",
    `<g:brand>${xml(brand.name)}</g:brand>`,
    // The vial carries no barcode (GTIN) and no manufacturer part number.
    "<g:identifier_exists>no</g:identifier_exists>",
    `<g:google_product_category>${GOOGLE_PRODUCT_CATEGORY}</g:google_product_category>`,
    `<g:product_type>${xml(PRODUCT_TYPE)}</g:product_type>`,
    // A pack is several identical vials grouped by the shop: a multipack.
    ...(item.vials > 1 ? [`<g:multipack>${item.vials}</g:multipack>`] : []),
    `<g:unit_pricing_measure>${item.unitPricingMeasure}</g:unit_pricing_measure>`,
    `<g:unit_pricing_base_measure>${item.unitPricingBaseMeasure}</g:unit_pricing_base_measure>`,
  ];
  return [
    "    <item>",
    ...lines.map((l) => `      ${l}`),
    ...item.shipping.map(shippingXml),
    "    </item>",
  ].join("\n");
}

/** The feed document: RSS 2.0 with Google's `g:` namespace. */
export function merchantFeedXml(origin: string): string {
  const items = feedItems(origin);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "  <channel>",
    `    <title>${xml(brand.name)}</title>`,
    `    <link>${xml(origin)}</link>`,
    `    <description>${xml(`${PRODUCT.name}, ${PRODUCT.size}: every pack size.`)}</description>`,
    ...items.map(itemXml),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

/** Bundles with no feed item, for the test: a pack Google would never see. */
export function bundlesMissingFromFeed(origin: string): Bundle[] {
  const ids = new Set(feedItems(origin).map((i) => i.id));
  return BUNDLES.filter((b) => !ids.has(b.sku));
}
