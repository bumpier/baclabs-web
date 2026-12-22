import Link from "next/link";
import type { Metadata } from "next";
import {
  BUNDLES,
  DELIVERY,
  DELIVERY_OPTIONS,
  GUARANTEE,
  PRICE_MATCH_BADGE,
  PRODUCT,
  VIAL_ML,
  drawsPerVial,
  formatMinor,
  formatMinorShort,
  perVialMinor,
} from "@/config/funnel";
import { FACTS } from "@/content/facts";
import { PACK_PAGES } from "@/config/products";
import { formatCutoffHour, WEEKEND_DISPATCH_NOTE } from "@/lib/delivery-date";
import { HERO_CTA_ID } from "@/lib/use-hero-cta-passed";
import { contentHref } from "@/lib/blog-migration";
import { getPaymentConfig } from "@/lib/payments/config";
import { reviewCards } from "@/lib/trustpilot-reviews";
import { FunnelStateProvider } from "@/components/funnel/FunnelState";
import { CheckoutRow } from "@/components/funnel/buy/parts";
import { PaymentMarks } from "@/components/funnel/PaymentMarks";
import { IrelandDeliveryNotice } from "@/components/funnel/IrelandDeliveryNotice";
import { VialImage } from "@/components/funnel/VialImage";
import { ProductSpecs } from "@/components/funnel/ProductSpecs";
import { TrustpilotReviewCards } from "@/components/funnel/TrustpilotReviewCards";
import { Faq } from "@/components/funnel/Faq";
import { StickyBuyBar } from "@/components/funnel/StickyBuyBar";
import { DeliveryNote, PriceSheet } from "@/components/home-b/PriceSheet";
import { DeliveryClock } from "@/components/home-b/DeliveryClock";
import { PlanSection } from "@/components/home-b/PlanSection";

/**
 * ALTERNATE HOME PAGE — a design proposal (22 Dec 2026), not the live home
 * page. The live one is app/(baclab)/(store)/page.tsx and is untouched.
 *
 * The idea: the first screen is the order form. Headline, the next-day
 * deadline, a price list and one button, on a phone as on a laptop; every
 * claim is made once, next to the thing it is about; the reviews come
 * straight after the price, not two-thirds of the way down.
 *
 * Not indexed and not in the sitemap: it repeats the home page's content, and
 * it carries no structured data, so it can never compete with "/".
 */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Bacteriostatic water 10ml vials (alternate home page)",
  robots: { index: false, follow: false },
  alternates: { canonical: "/" },
};

const LOWEST_PER_VIAL = Math.min(...BUNDLES.map(perVialMinor));
const NEXT_DAY = DELIVERY_OPTIONS.find((o) => o.id === "next_day");
const STANDARD = DELIVERY_OPTIONS.find((o) => o.id === "standard");
const FREE_FROM = DELIVERY.freeFromMinor;

export default function AlternateHomePage() {
  const cryptoEnabled = getPaymentConfig().methods.some((m) => m !== "card");
  // The review that speaks to speed and price, the two reasons people buy here.
  const cards = reviewCards();
  const quote = cards.find((r) => /deliver/i.test(r.text) && /pric/i.test(r.text)) ?? cards[0];

  return (
    <FunnelStateProvider>
      {/* ══ 1. THE ORDER FORM ════════════════════════════════════════
          Phone order: headline, deadline, price list, button, then the
          photo. From lg the headline and photo sit left, the form right. */}
      <section
        aria-labelledby="hb-heading"
        className="mx-auto w-full max-w-6xl px-5 pb-16 pt-6 sm:px-8 sm:pt-12 lg:pb-24"
      >
        <div className="grid items-start gap-x-16 gap-y-6 lg:grid-cols-12">
          <div className="lg:col-span-6 lg:row-start-1">
            <h1
              id="hb-heading"
              className="text-[1.85rem] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-5xl lg:text-[3.4rem]"
            >
              Bacteriostatic water (BAC&nbsp;water) from {formatMinor(LOWEST_PER_VIAL)} a&nbsp;vial
            </h1>
            <p className="mt-4 text-base text-ink sm:mt-5 sm:text-lg">
              Sealed {VIAL_ML}ml multi-dose vials, sent from UK stock.{" "}
              {PRICE_MATCH_BADGE ? (
                <a href="#guarantee" className="link font-semibold">
                  {PRICE_MATCH_BADGE}.
                </a>
              ) : null}
            </p>
            <DeliveryClock className="mt-2 text-sm text-ink-soft sm:mt-3 sm:text-base" />
            <div className="mt-10 hidden lg:block">
              <VialImage priority sizes="34rem" />
            </div>
          </div>

          <div id="buy" className="min-w-0 scroll-mt-24 lg:col-span-6 lg:row-span-2 lg:row-start-1">
            <PriceSheet />
            <div className="mt-5">
              <CheckoutRow cryptoEnabled={cryptoEnabled} stepper={false} id={HERO_CTA_ID} />
            </div>
            <div className="mt-4">
              <DeliveryNote />
            </div>
            <p className="mt-2 text-sm text-ink-soft">
              {DELIVERY.dispatchLine
                ? `Dispatched the same working day when you order by ${formatCutoffHour()}. `
                : null}
              You pay on Stripe&rsquo;s secure page, which also takes your address.
            </p>
            <IrelandDeliveryNotice className="mt-3" />
            <div className="mt-4">
              <PaymentMarks />
            </div>
            {/* The photograph, on a phone: after the button, so the first
                screen is the choice and the button. From lg it sits under
                the headline instead. */}
            <div className="mx-auto mt-8 max-w-[15rem] lg:hidden">
              <VialImage sizes="15rem" />
            </div>
            {quote ? (
              <figure className="mt-8 border-l-2 border-line pl-4">
                <blockquote className="text-base text-ink">&ldquo;{quote.text}&rdquo;</blockquote>
                <figcaption className="mt-2 text-sm text-ink-soft">
                  {quote.author}, in a {quote.stars}-star review.{" "}
                  <a href={quote.url} target="_blank" rel="noopener noreferrer" className="link">
                    Read it on Trustpilot
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </figcaption>
              </figure>
            ) : null}
          </div>
        </div>
      </section>

      {/* ══ 2. PROOF, STRAIGHT AFTER THE PRICE ═══════════════════════ */}
      <div className="border-t border-line">
        <TrustpilotReviewCards />
      </div>

      {/* ══ 3. DELIVERY, AS THE SEQUENCE IT IS ═══════════════════════ */}
      <section aria-labelledby="hb-delivery" className="border-y border-line bg-neutral">
        <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <h2 id="hb-delivery" className="text-3xl sm:text-4xl">
            From order to your door
          </h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-3">
            <li>
              <p className="font-display text-5xl font-bold leading-none text-brand">1</p>
              <h3 className="mt-4 text-lg">Order by {formatCutoffHour()}</h3>
              <p className="mt-2 text-base text-ink-soft">On any working day. {WEEKEND_DISPATCH_NOTE}</p>
            </li>
            <li>
              <p className="font-display text-5xl font-bold leading-none text-brand">2</p>
              <h3 className="mt-4 text-lg">Packed and sent the same day</h3>
              <p className="mt-2 text-base text-ink-soft">
                Sealed, tamper-evident vials, packed securely, with a tracking link sent by email.
              </p>
            </li>
            <li>
              <p className="font-display text-5xl font-bold leading-none text-brand">3</p>
              <h3 className="mt-4 text-lg">With you the next working day</h3>
              <p className="mt-2 text-base text-ink-soft">
                {NEXT_DAY && FREE_FROM !== null ? (
                  <>
                    Next day by {NEXT_DAY.carrier}: free on orders of{" "}
                    <span className="tabular">{formatMinorShort(FREE_FROM)}</span> or more, otherwise{" "}
                    <span className="tabular">{formatMinorShort(NEXT_DAY.priceMinor)}</span>.
                  </>
                ) : null}{" "}
                {STANDARD ? (
                  <>
                    Or {STANDARD.carrier} for <span className="tabular">{formatMinorShort(STANDARD.priceMinor)}</span>,{" "}
                    {STANDARD.transit}.
                  </>
                ) : null}
              </p>
            </li>
          </ol>
          <p className="mt-10 text-sm text-ink-soft">
            <Link href="/track" className="link">
              Track an order
            </Link>{" "}
            or read the{" "}
            <Link href="/delivery" className="link">
              delivery policy
            </Link>
            .
          </p>
        </div>
      </section>

      {/* ══ 4. THE GUARANTEE, SAID ONCE AND IN FULL ══════════════════ */}
      {PRICE_MATCH_BADGE && GUARANTEE.body ? (
        <section id="guarantee" aria-labelledby="hb-guarantee" className="scroll-mt-20 bg-brand text-white">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-12">
            <h2
              id="hb-guarantee"
              className="text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] text-white sm:text-6xl lg:col-span-7"
            >
              {PRICE_MATCH_BADGE}.
            </h2>
            <div className="lg:col-span-5 lg:pt-2">
              <p className="text-lg text-white/90">{GUARANTEE.body}</p>
              <p className="mt-5 text-base text-white/80">
                Our prices run from <span className="tabular">{formatMinor(LOWEST_PER_VIAL)}</span> to{" "}
                <span className="tabular">{formatMinor(PRODUCT.unitPriceMinor)}</span> a vial, depending on the pack.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* ══ 5. WHAT IS IN THE VIAL ═══════════════════════════════════ */}
      <section aria-labelledby="hb-vial" className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 id="hb-vial" className="text-3xl sm:text-4xl">
              What is in the vial
            </h2>
            <p className="measure mt-5 text-lg text-ink-soft">
              Sterile water with a bacteriostatic preservative, in a sealed {VIAL_ML}ml multi-dose vial. The
              preservative inhibits bacterial growth once the stopper has been punctured, so one vial can be
              entered again for up to {FACTS.openedLimitDays} days. Plain sterile water has no preservative and
              is single-use once opened.
            </p>
            <p className="measure mt-4 text-lg text-ink-soft">
              One vial gives <span className="tabular">{drawsPerVial(1)}</span> draws at 1ml, or{" "}
              <span className="tabular">{drawsPerVial(2)}</span> at 2ml. It is sold as a laboratory and research
              diluent, and it is not a medicine.
            </p>
            <p className="mt-6 text-sm">
              <Link href={contentHref("/guides/what-is-bacteriostatic-water")} className="link">
                What bacteriostatic water is
              </Link>
              <span aria-hidden="true" className="mx-2 text-ink-soft">
                /
              </span>
              <Link href={contentHref("/guides/bacteriostatic-water-vs-sterile-water")} className="link">
                How it compares with sterile water
              </Link>
            </p>
          </div>
          <div className="min-w-0 lg:col-span-7">
            <ProductSpecs />
          </div>
        </div>
      </section>

      {/* ══ 6. FOR REGULAR BUYERS ════════════════════════════════════ */}
      <PlanSection />

      {/* ══ 7. QUESTIONS ═════════════════════════════════════════════ */}
      <section aria-labelledby="hb-faq" className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
          <h2 id="hb-faq" className="text-3xl sm:text-4xl">
            Questions
          </h2>
          <p className="text-sm text-ink-soft">
            <Link href="/faq" className="link">
              All questions
            </Link>
            <span aria-hidden="true" className="mx-2">
              /
            </span>
            <Link href="/contact" className="link">
              Contact us
            </Link>
          </p>
        </div>
        <div className="mt-8">
          <Faq />
        </div>

        {/* The pack pages stay linked from the home page for search, as one
            line of links rather than six cards. */}
        <p className="mt-14 text-sm text-ink-soft">
          Every pack has its own page:{" "}
          {PACK_PAGES.map((p, i) => (
            <span key={p.slug}>
              <Link href={`/products/${p.slug}`} className="link">
                {p.shortLabel}
              </Link>
              {i < PACK_PAGES.length - 1 ? ", " : "."}
            </span>
          ))}{" "}
          <Link href="/products" className="link">
            Compare them all
          </Link>
          .
        </p>
      </section>

      <div aria-hidden="true" className="h-28 lg:hidden" />
      <StickyBuyBar />
    </FunnelStateProvider>
  );
}
