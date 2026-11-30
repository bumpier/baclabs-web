/**
 * Test suite for the Google Merchant Center feed in lib/merchant-feed.ts.
 * Run with `npm run test:feed`. Exits non-zero on any failure, like
 * scripts/test-upsell.ts.
 *
 * Google disapproves an item whose feed disagrees with its landing page, so
 * these checks hold every item to the pack page it links to and to what the
 * checkout would charge, with the delivery choice switched on and off. They
 * also hold the line that matters most for ad review: the Lab Kit and the
 * Starter Kit are never in the feed, and nothing in it reads as medical.
 */
import { BUNDLES, LAB_KIT, STARTER_KIT, deliveryMinorFor, deliveryOptionsFor } from "@/config/funnel";
import { PACK_PAGES, bundleForPack, packPath } from "@/config/products";
import { MEDICAL_RULES, PRESERVATIVE_RULES, PRICE_SUPERLATIVE_RULES, normalise } from "@/lib/content-rules";
import { bundlesMissingFromFeed, feedItems, feedPrice, merchantFeedXml } from "@/lib/merchant-feed";

let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) return;
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  failures++;
}

const ORIGIN = "https://shop.example";

for (const choice of ["on", "off"]) {
  process.env.NEXT_PUBLIC_DELIVERY_CHOICE = choice;
  // The kit being on sale must make no difference to the feed.
  for (const kit of ["1", ""]) {
    process.env.NEXT_PUBLIC_LAB_KIT = kit;
    const tag = `choice ${choice}, kit ${kit || "off"}`;
    const items = feedItems(ORIGIN);
    const feed = merchantFeedXml(ORIGIN);

    check(`${tag}: one item per pack page`, items.length === PACK_PAGES.length, `${items.length} items`);
    check(`${tag}: every bundle is in the feed`, bundlesMissingFromFeed(ORIGIN).length === 0);
    check(`${tag}: ids are unique`, new Set(items.map((i) => i.id)).size === items.length);
    check(`${tag}: one <item> per item`, (feed.match(/<item>/g) ?? []).length === items.length);

    for (const pack of PACK_PAGES) {
      const bundle = bundleForPack(pack);
      const item = items.find((i) => i.id === bundle.sku);
      if (!item) {
        check(`${tag}: ${bundle.sku} has an item`, false);
        continue;
      }
      check(`${tag}: ${bundle.sku} links to its own pack page`, item.link === `${ORIGIN}${packPath(pack)}`, item.link);
      check(`${tag}: ${bundle.sku} is priced as the bundle`, item.priceMinor === bundle.priceMinor);
      check(`${tag}: ${bundle.sku} states its price in the feed`, feed.includes(`<g:price>${feedPrice(bundle.priceMinor)}</g:price>`));
      check(`${tag}: ${bundle.sku} title is within Google's 150 characters`, item.title.length <= 150, String(item.title.length));
      check(`${tag}: ${bundle.sku} has an image`, Boolean(item.imageLink?.startsWith(ORIGIN)));

      // Delivery is what checkout would offer for this pack bought alone.
      const offered = deliveryOptionsFor(bundle.priceMinor);
      if (offered.length > 0) {
        check(
          `${tag}: ${bundle.sku} lists the delivery options checkout offers`,
          item.shipping.length === offered.length &&
            offered.every((o, n) => item.shipping[n].service === o.option.label && item.shipping[n].priceMinor === o.priceMinor)
        );
      } else {
        check(
          `${tag}: ${bundle.sku} quotes the one delivery price`,
          item.shipping.length === 1 && item.shipping[0].priceMinor === deliveryMinorFor(bundle.priceMinor)
        );
      }
    }

    // The kit is never a product here, whether or not it is on sale.
    const lower = feed.toLowerCase();
    for (const sku of [LAB_KIT.sku, STARTER_KIT.sku, ...LAB_KIT.parts.map((p) => p.sku)]) {
      check(`${tag}: no ${sku} in the feed`, !lower.includes(sku));
    }
    for (const word of ["syringe", "needle", "swab", "lab kit", "starter kit", STARTER_KIT.path]) {
      check(`${tag}: the feed never says "${word}"`, !lower.includes(word));
    }

    // The same copy rules as the articles: no medical framing, the
    // preservative unnamed, no price superlative.
    const prose = normalise(items.flatMap((i) => [i.title, i.description]).join("\n¦\n"));
    for (const { re, why } of [...MEDICAL_RULES, ...PRESERVATIVE_RULES, ...PRICE_SUPERLATIVE_RULES]) {
      const m = prose.match(re);
      check(`${tag}: feed copy is clean (${why})`, !m, m?.[0]);
    }
  }
}

// A sanity check on the document itself.
const doc = merchantFeedXml(ORIGIN);
check("the feed declares Google's namespace", doc.includes('xmlns:g="http://base.google.com/ns/1.0"'));
check("the feed is closed", doc.trimEnd().endsWith("</rss>"));
check("no unescaped ampersand", !/&(?!amp;|lt;|gt;|quot;|apos;)/.test(doc));
check("every bundle has a pack page to be listed from", BUNDLES.length === PACK_PAGES.length);

if (failures > 0) {
  console.error(`\n${failures} merchant feed check(s) failed.`);
  process.exit(1);
}
console.log("Merchant feed checks passed.");
