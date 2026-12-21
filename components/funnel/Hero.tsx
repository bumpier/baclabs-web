import {
  BUNDLES,
  PRICE_CLAIM_HEADLINE,
  PRICE_MATCH_BADGE,
  UK_STOCK_LINE,
  PRODUCT,
  freeDeliveryBadge,
  nextDayBadge,
  referenceUnitPriceMinor,
  saleSaveLabel,
  saleUnitSavingMinor,
  saleVisible,
  VIAL_ML,
  bundleById,
  drawsPerVial,
  formatMinor,
  perMlMinor,
} from "@/config/funnel";
import { SaleTag } from "@/components/funnel/SaleTag";
import { VialImage } from "@/components/funnel/VialImage";
import { FACTS } from "@/content/facts";
import { HERO_CTA_ID } from "@/lib/use-hero-cta-passed";

/**
 * The landing hero.
 *
 * This sits ABOVE the product section so the page opens on the thing being
 * sold rather than on a price ladder. Everything in it is a fact already
 * held in config/funnel.ts — the fill volume, the preservative percentage,
 * the price, the price per millilitre, the draw count. There is no rating,
 * no customer logo and no engagement figure, because none exists; see
 * lib/reviews.ts for why inventing them is not an option.
 *
 * The load sequence is the page's ONE piece of non-user-triggered motion:
 * a short staggered rise, ~380ms end to end. Nothing else on the page
 * animates on its own, and `prefers-reduced-motion` collapses this to a
 * plain fade with no travel (see app/globals.css).
 */

const PRICE = formatMinor(PRODUCT.unitPriceMinor);

/** Facts pinned around the vial. Each is verifiable from the product itself. */
const SPEC_CHIPS = [
  `${VIAL_ML}ml fill`,
  "Sealed multi-dose vial",
];

/**
 * Things that are true today. The dispatch line (DELIVERY.dispatchLine) is
 * left to the closing section and the FAQ; the next-day line covers speed.
 *
 * The price and delivery lines are read from config rather than typed, and
 * the price claim links to the guarantee that substantiates it — see
 * PRICE_MATCH_BADGE in config/funnel.ts for why that link is not optional.
 * `filter` drops any of them the moment config stops making the claim; the
 * next-day line, while next day cannot be bought.
 */
const TRUST: { label: string; href?: string }[] = [
  { label: PRICE_MATCH_BADGE, href: "#guarantee" },
  { label: freeDeliveryBadge() },
  { label: nextDayBadge() },
  { label: "Secure checkout by Stripe" },
  { label: UK_STOCK_LINE },
  { label: "Sealed, tamper-evident vial" },
  { label: "Sold as a laboratory and research diluent" },
].filter((t) => t.label);

export function Hero() {
  const single = bundleById("single") ?? BUNDLES[0];
  // The cheapest per-ml tier, computed rather than assumed, so re-pricing a
  // bundle in config can never leave this line stating the wrong figure.
  const cheapest = BUNDLES.reduce((a, b) => (perMlMinor(b) < perMlMinor(a) ? b : a));

  const sale = saleVisible();
  const perMlSingle = formatMinor(Math.round(perMlMinor(single)));
  const perMlBest = formatMinor(Math.round(perMlMinor(cheapest)));

  return (
    <section className="relative overflow-hidden bg-paper" aria-labelledby="hero-heading">
      <div className="shell-wide relative py-20 sm:py-28 lg:py-32">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* ── Left: the pitch ─────────────────────────────────── */}
          <div className="lg:col-span-7">
            {/* The price claim, big, before the product name (21 Dec 2026).
                It links to the beat-price terms that back it. */}
            {PRICE_CLAIM_HEADLINE ? (
              <a
                href="#guarantee"
                className="animate-rise stagger-1 mb-6 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-brand px-5 py-3 font-display text-xl font-bold uppercase tracking-tight text-white sm:text-2xl"
              >
                {PRICE_CLAIM_HEADLINE}
                {UK_STOCK_LINE ? (
                  <span className="rounded-full bg-white px-3 py-0.5 text-sm tracking-wide text-brand-deep">
                    {UK_STOCK_LINE}
                  </span>
                ) : null}
              </a>
            ) : null}
            <h1
              id="hero-heading"
              className="animate-rise stagger-1 text-4xl sm:text-5xl lg:text-6xl"
            >
              {/* The keyword first: this is the line Google rewrites titles
                  from, and every ranking page on this query leads with the
                  product and the size. The former headline is now the
                  subhead, unchanged. */}
              {PRODUCT.name} {VIAL_ML}ml, UK stock
            </h1>

            <p className="animate-rise stagger-3 mt-4 font-display text-2xl font-medium text-ink-soft sm:text-3xl">
              Sealed at ten millilitres.
            </p>

            <p className="animate-rise stagger-3 measure mt-5 text-lg text-ink-soft">
              Sterile water with a bacteriostatic preservative. A sealed
              multi-dose vial &mdash; <span className="tabular">{drawsPerVial(1)}</span> draws at
              1ml, or <span className="tabular">{drawsPerVial(2)}</span> at 2ml. Also sold as bac
              water or mixing water.
            </p>

            {/* Price, stated plainly before any button asks for a decision. */}
            <div className="animate-rise stagger-3 mt-8 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="font-display text-3xl font-bold text-ink">{PRICE}</p>
              {sale ? (
                <p className="flex items-baseline gap-2">
                  <span className="tabular text-lg text-ink-soft line-through">
                    {formatMinor(referenceUnitPriceMinor())}
                  </span>
                  <SaleTag label={saleSaveLabel()} size="md" />
                </p>
              ) : null}
              <p className="text-base text-ink-soft">
                a vial &middot; <span className="tabular">{perMlSingle}</span> per ml, down to{" "}
                <span className="tabular">{perMlBest}</span> in a{" "}
                <span className="tabular">{cheapest.vials}</span>-pack
              </p>
            </div>
            {/* The saving in pounds, not only as a percentage: a figure the
                reader keeps is the one they act on. */}
            {sale ? (
              <p className="animate-rise stagger-3 mt-2 text-base font-semibold text-brand-deep">
                You save <span className="tabular">{formatMinor(saleUnitSavingMinor())}</span> a vial
              </p>
            ) : null}

            <div className="animate-rise stagger-4 mt-8 flex flex-col gap-3 sm:flex-row">
              {/* "Choose your pack", not "Buy now": this scrolls to the pack
                  selector, where DEFAULT_BUNDLE_ID preselects the 10-vial tier
                  at a different price. A button that named the single-vial
                  price and then opened a £34.99 selection was stating one
                  price and delivering another. "from" is the accurate word
                  and keeps the figure that the title and meta description
                  brought the visitor here on. */}
              <a id={HERO_CTA_ID} href="#buy" className="btn-cta sm:w-auto">
                Choose your pack &mdash; from {PRICE}
              </a>
              <a href="#specification" className="btn-quiet">
                See the specification
              </a>
            </div>

            <ul className="animate-rise stagger-5 mt-8 flex flex-wrap gap-x-6 gap-y-2">
              {TRUST.map((t) => (
                <li key={t.label} className="flex items-center gap-2 text-sm text-ink-soft">
                  <CheckMark />
                  {t.href ? (
                    <a href={t.href} className="underline decoration-line underline-offset-4 hover:text-ink">
                      {t.label}
                    </a>
                  ) : (
                    t.label
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* ── Right: the product, with its facts pinned to it ──── */}
          <div className="animate-drift-in stagger-2 lg:col-span-5">
            <div className="relative mx-auto max-w-sm lg:max-w-none">
              <div className="surface-card relative p-6 sm:p-8">
                <VialImage priority />
              </div>

              {/* Floating spec chips. Positioned only from `sm` up — on a
                  phone they stack underneath, where they are readable
                  instead of overlapping the product. */}
              <ul className="mt-4 flex flex-wrap justify-center gap-2 sm:hidden">
                {SPEC_CHIPS.map((c) => (
                  <li key={c} className="chip text-xs">
                    {c}
                  </li>
                ))}
              </ul>

              <div aria-hidden="true" className="hidden sm:block">
                <span className="chip animate-drift-in stagger-3 absolute -left-4 top-12 shadow-lift">
                  {SPEC_CHIPS[0]}
                </span>
                <span className="chip animate-drift-in stagger-4 absolute -left-2 bottom-14 shadow-lift">
                  {SPEC_CHIPS[1]}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── The three figures that decide the purchase ──────────
            Real measurements, not engagement metrics. Each card gets its
            own ground so the row reads as three facts rather than one
            repeated card. */}
        <ul className="mt-16 grid gap-4 sm:grid-cols-3 lg:mt-20">
          <StatCard figure={`${VIAL_ML}ml`} label="Fill volume per sealed vial" />
          <StatCard figure={`${FACTS.openedLimitDays} days`} label="In use after the first puncture" />
          <StatCard
            figure={perMlBest}
            label={`Per ml at ${cheapest.vials} vials, from ${perMlSingle} at one`}
          />
        </ul>
      </div>
    </section>
  );
}

function StatCard({ figure, label }: { figure: string; label: string }) {
  return (
    <li className="surface-card px-6 py-7">
      <p className="font-display text-4xl font-bold text-ink sm:text-5xl">{figure}</p>
      <p className="mt-2 text-sm text-ink-soft">{label}</p>
    </li>
  );
}

function CheckMark() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M3 8.5 6.2 11.6 13 4.8"
        stroke="var(--color-primary)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
