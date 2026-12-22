import Link from "next/link";
import type { Metadata } from "next";
import { brand } from "@/config/brand";
import {
  BUNDLES,
  PRICE_MATCH_BADGE,
  PRICES_UPDATED,
  PRODUCT,
  PRODUCT_IMAGES,
  STOCK_LEVEL,
  WHY_BUY,
  formatMinor,
  freeDeliveryBadge,
  nextDayBadge,
} from "@/config/funnel";
import { FAQ_PUBLISHABLE } from "@/config/faq";
import { REVIEWS, HAS_REVIEWS, averageRating } from "@/lib/reviews";
import { canonicalOrigin } from "@/lib/site-url";
import { getPaymentConfig } from "@/lib/payments/config";
import { JsonLd } from "@/components/JsonLd";
import { FunnelStateProvider } from "@/components/funnel/FunnelState";
import { TrustBar } from "@/components/funnel/TrustBar";
import { BuyBoxPills } from "@/components/funnel/buy/BuyBoxPills";
import { ProductMedia } from "@/components/funnel/ProductMedia";
import { ProductSpecs } from "@/components/funnel/ProductSpecs";
import { AboutBand } from "@/components/funnel/AboutProduct";
import { PackGrid } from "@/components/products/PackGrid";
import { StickyBuyBar } from "@/components/funnel/StickyBuyBar";
import { Faq } from "@/components/funnel/Faq";
import { Reviews } from "@/components/funnel/Reviews";
import { TrustpilotReviews } from "@/components/funnel/TrustpilotReviews";
import { TrustpilotReviewCards } from "@/components/funnel/TrustpilotReviewCards";
import { PACK_PAGES } from "@/config/products";
import {
  priceValidUntil,
  productAlternateNames,
  productPropertiesSchema,
  returnPolicySchema,
  shippingDetailsFor,
} from "@/lib/product-schema";

// Nothing on this page depends on the request, so it prerenders. Keep it
// that way: adding per-request data here also makes middleware run on every
// visit (see middleware.ts).
export const dynamic = "force-static";

const SITE = canonicalOrigin();
const PRICE = formatMinor(PRODUCT.unitPriceMinor);

/**
 * The home page's section spacing. `.section` gives every block 80px (112px
 * from `sm`) above and below, which on a page of ten blocks was a third of
 * its length. The page was shortened on 22 Dec 2026: half the padding here,
 * and the reviews moved up into the buy section.
 */
const TIGHT = "section !py-10 sm:!py-14";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function FunnelPage() {
  const cryptoEnabled = getPaymentConfig().methods.some((m) => m !== "card");

  /**
   * The product, as ONE entity with an AGGREGATE offer.
   *
   * This page used to carry every bundle Offer inline, because it was
   * the only place any of them could be bought. It still sells — but each
   * tier now also has its own page under /products carrying the Product for
   * its own SKU. Repeating those Offers here would mint every SKU twice, on
   * two URLs, and put this page into competition with the pack pages it
   * links to.
   *
   * AggregateOffer is the construct for exactly this: it states that the
   * product sells here across a price range, with a count, WITHOUT minting
   * SKU-level offers that already exist elsewhere. So:
   *
   *   this page          → Product (parent SKU) + AggregateOffer, price range
   *   /products/<pack>   → Product (tier SKU)   + one Offer, one price
   *
   * Reviews stay HERE rather than on the pack pages. They are about the
   * product, not about a quantity of it, and attaching one set of reviews to
   * every SKU would multiply a single body of feedback across all of them.
   */
  const prices = BUNDLES.map((b) => b.priceMinor);
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${PRODUCT.name} ${PRODUCT.size}`,
    description: `${PRODUCT.composition} ${PRODUCT.use}`,
    sku: "baclab-10ml",
    url: SITE,
    // Google will not show a Product rich result without an image. Taken from
    // the same list the hero renders, so the photo in search is the photo on
    // the page. Omitted, not faked, while there is no photograph.
    ...(PRODUCT_IMAGES.length > 0
      ? { image: PRODUCT_IMAGES.map((i) => `${SITE}${i.src}`) }
      : {}),
    brand: { "@type": "Brand", name: brand.name },
    // The names people search by. Visible on the page ("also sold as…").
    alternateName: productAlternateNames(),
    // The technical-data rows, as PropertyValue.
    additionalProperty: productPropertiesSchema(),
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "GBP",
      // Derived from the tier list, so re-pricing moves the range with it.
      // Charged prices only — the sale's struck-through reference figure is
      // presentation and never reaches structured data.
      lowPrice: (Math.min(...prices) / 100).toFixed(2),
      highPrice: (Math.max(...prices) / 100).toFixed(2),
      offerCount: BUNDLES.length,
      priceValidUntil: priceValidUntil(),
      availability:
        STOCK_LEVEL === null || STOCK_LEVEL > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      // Shipping is quoted against the cheapest tier: it is the one whose
      // rate a "from £5.99" listing would be read as describing.
      ...(shippingDetailsFor(Math.min(...prices))
        ? { shippingDetails: shippingDetailsFor(Math.min(...prices)) }
        : {}),
      hasMerchantReturnPolicy: returnPolicySchema(),
    },
    // Emitted ONLY when real reviews exist.
    ...(HAS_REVIEWS
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: averageRating(),
            reviewCount: REVIEWS.length,
          },
          review: REVIEWS.map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.author },
            datePublished: r.datePublished,
            name: r.title,
            reviewBody: r.body,
            reviewRating: {
              "@type": "Rating",
              ratingValue: r.rating,
              bestRating: 5,
            },
          })),
        }
      : {}),
  };

  // Only fully-answered questions are published — see config/faq.ts.
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_PUBLISHABLE.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  // The page as a page, so it can carry a `dateModified`. Product has no such
  // field in schema.org; WebPage does, and the date is the one recorded in
  // config when the prices last changed — not a build timestamp.
  const webPageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${SITE}/#webpage`,
    url: SITE,
    name: `${PRODUCT.name} ${PRODUCT.size}`,
    inLanguage: "en-GB",
    dateModified: PRICES_UPDATED,
    isPartOf: { "@id": `${SITE}/#website` },
    about: { "@id": `${SITE}/#organization` },
  };

  const whyBuy = WHY_BUY.filter((w) => w.title && w.body);

  return (
    <>
      <JsonLd data={productSchema} />
      <JsonLd data={faqSchema} />
      <JsonLd data={webPageSchema} />

      {/* The sale, delivery and price-match lines that used to sit in a bar
          here are in the strip under the header (AnnouncementBanner), with
          the next-day countdown, on every storefront page. */}

      <FunnelStateProvider>
        {/* ══ 1. PRODUCT, THE LANDING VIEW ════════════════════════════════════════════
            Shopify style: the photo on the left with the specification
            under it, the buy box on the right. The home page sells; the
            pack pages under /products exist for search and indexing, not to
            take the sale away from here.

            The DOM is in phone order (photo, buy box, specification), so on
            a phone the details never stand between the photo and the price.
            From lg up the specification moves under the photo and the buy
            box spans both rows beside them. */}
        <section
          id="product"
          className="section scroll-mt-24 !pb-10 !pt-6 sm:!pb-14 sm:!pt-10"
          aria-labelledby="buy-heading"
        >
          <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-6 lg:col-start-1 lg:row-start-1">
              {/* `priority`: this photo is the largest thing in the landing
                  view on a phone, so it is the page's LCP element. Without
                  it next/image marks it loading="lazy" and the browser
                  waits for layout before it even requests the file
                  (Lighthouse, 22 Dec 2026: LCP 4.6s with the lazy image). */}
              <ProductMedia priority />
            </div>
            <div
              id="buy"
              className="min-w-0 scroll-mt-24 lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1"
            >
              <BuyBoxPills cryptoEnabled={cryptoEnabled} />
            </div>
            {/* Selected 4 and 5-star Trustpilot reviews, copied into
                lib/trustpilot-reviews.ts. They sit in the buy section
                because they are what a buyer reads before paying: on a
                phone straight after the buy box, ahead of the
                specification; from lg up in a full-width row under the
                photo, the specification and the buy box. */}
            <TrustpilotReviewCards className="min-w-0 lg:col-span-12 lg:row-start-3" />
            <div className="min-w-0 lg:col-span-6 lg:col-start-1 lg:row-start-2">
              <ProductSpecs />
            </div>
          </div>
        </section>

        {/* The reasons to buy here, straight under the buy section. The hero
            that used to stand above it was removed on 21 Dec 2026: the photo
            and the pack chooser are now the landing view, so checkout is one
            click from arrival. */}
        <TrustBar />

        {/* ── Reviews from config/reviews.json: renders nothing until it is
            filled ── */}
        <Reviews />
        {/* Trustpilot's own score widget, once the profile is ready to show
            one. Until then the request for a review is the line under the
            review cards. */}
        {brand.trustpilot.showRating ? <TrustpilotReviews /> : null}

        {/* ══ 2. THE PACK PAGES ═════════════════════════════════════
            Not a second buy step: the panel above already sells. This is the
            link surface for the pages under /products, which exist to be
            indexed for the different searches the home page cannot rank for on
            its own ("bacteriostatic water 100 vials wholesale" is not
            the same query as "bacteriostatic water 10ml").

            It has to stay on the page for those URLs to be crawled at all: a
            sitemap entry is a hint, an internal link is the path. One row of
            small tiles is enough for that. */}
        <section className={TIGHT} aria-labelledby="packs-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
            <h2 id="packs-heading" className="text-2xl sm:text-3xl">
              BAC water prices and pack sizes
            </h2>
            <p className="text-sm text-ink-soft">
              <Link href="/products" className="link">
                Compare every size
              </Link>
            </p>
          </div>
          <p className="mt-2 text-base text-ink-soft">
            The same sealed {PRODUCT.size} in every pack. Only the quantity
            and the price per vial change.
          </p>
          <div className="mt-6">
            <PackGrid compact />
          </div>
        </section>

        {/* ══ 3. INFORMATION ════════════════════════════════════════
            Where to buy it and what it is, in sentences a search engine or
            an assistant can quote, side by side. The dark "28 days" band and
            the comparison table that followed were removed when the page was
            shortened: both restated what these two passages and the
            specification already say. */}
        <AboutBand className={`${TIGHT} !pt-0 sm:!pt-0`} />

        {/* ── Why buy from us — renders nothing until populated ── */}
        {whyBuy.length > 0 ? (
          <section className={`${TIGHT} !pt-0 sm:!pt-0`} aria-labelledby="why-heading">
            <h2 id="why-heading" className="text-2xl sm:text-3xl">
              Why buy BAC water from us
            </h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {whyBuy.map((w) => (
                <li
                  key={w.title}
                  className="rounded-panel border border-line bg-surface p-6"
                >
                  <h3 className="text-lg">{w.title}</h3>
                  <p className="mt-2 text-base text-ink-soft">{w.body}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* ══ 4. FAQ ════════════════════════════════════════════════ */}
        <section id="faq" className={`${TIGHT} scroll-mt-24 !pt-0 sm:!pt-0`} aria-labelledby="faq-heading">
          {/* Heading and links share one row so the list can take the full
              width below it, split into two columns on wider screens. */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
            <h2 id="faq-heading" className="text-2xl sm:text-3xl">
              BAC water questions
            </h2>
            <p className="text-sm text-ink-soft">
              <Link href="/faq" className="link">
                All questions
              </Link>
              <span aria-hidden="true" className="mx-2">
                &middot;
              </span>
              <Link href="/contact" className="link">
                Contact us
              </Link>
            </p>
          </div>
          <div className="mt-6">
            <Faq />
          </div>
        </section>

        {/* ── Final CTA ──────────────────────────────────────────
            One slim card: the offer on the left, the button on the right.
            It was a centred block a full screen tall. */}
        <section className={`${TIGHT} !pt-0 sm:!pt-0`} aria-labelledby="final-heading">
          <div className="surface-card px-6 py-8 sm:px-10 lg:flex lg:items-center lg:justify-between lg:gap-12">
            <div className="min-w-0">
              <h2 id="final-heading" className="text-2xl sm:text-3xl">
                Ready to order BAC water?
              </h2>
              <p className="mt-2 text-base text-ink-soft">
                {PRODUCT.name}, {PRODUCT.size}, from{" "}
                <span className="tabular">{PRICE}</span> a vial. Your delivery
                address is collected by Stripe at checkout.
              </p>
              {/* The same claims as the buy box, restated where the decision
                  is actually made. Both price and delivery lines come from
                  config, so this row can never outlive the policy behind
                  it. */}
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
                {PRICE_MATCH_BADGE ? (
                  <li>
                    <a href="#guarantee" className="link">
                      {PRICE_MATCH_BADGE}
                    </a>
                  </li>
                ) : null}
                {freeDeliveryBadge() ? <li>{freeDeliveryBadge()}</li> : null}
                {nextDayBadge() ? <li>{nextDayBadge()}</li> : null}
                <li>Secure checkout by Stripe</li>
                <li>
                  <Link href="/returns" className="link">
                    Returns &amp; refunds
                  </Link>
                </li>
              </ul>
            </div>
            <div className="mt-6 w-full max-w-xs shrink-0 lg:mt-0">
              {/* The paragraph beside it already states the price, so the
                  button only has to say what it does: #buy opens a selector,
                  it does not buy. */}
              <a href="#buy" className="btn-cta">
                Choose your pack
              </a>
            </div>
          </div>
        </section>

        {/* Reserve room so the mobile bar never covers the footer links.
            Bumped from h-24: StickyBuyBar now has a third text line
            (the price-match badge). */}
        <div aria-hidden="true" className="h-28 lg:hidden" />
        <StickyBuyBar />
      </FunnelStateProvider>
    </>
  );
}
