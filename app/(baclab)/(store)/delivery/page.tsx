import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/LegalPage";
import {
  BUNDLES,
  DELIVERY,
  deliveryChoiceEnabled,
  deliveryOptionsFor,
  formatMinor,
  formatMinorShort,
  nextDayOffered,
  shipsFree,
} from "@/config/funnel";
import { formatCutoffHour } from "@/lib/delivery-date";
import { DAMAGE_REPORT_DAYS } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { deliveryCostSentence } from "@/lib/buying-answers";

export const metadata: Metadata = pageMetadata({
  // "bac water next day delivery" is a real buyer search (Search Console,
  // Sept–Dec 2026). Named only while checkout can sell next day.
  title: nextDayOffered() ? "BAC water delivery — UK next day and tracked" : "BAC water delivery — UK tracked",
  // The prices themselves, from config: the old description said the page
  // covers "what delivery costs" without saying what it costs, which is the
  // one thing a searcher wants from the result.
  description: `BAC water delivery from UK stock. ${deliveryCostSentence()}`,
  path: "/delivery",
});

/**
 * The delivery policy on a page of its own (30 Nov 2026). Everything here
 * was already on the site, in the FAQ, the buy box, the terms and the
 * returns policy; Google Merchant Center wants it at one address it can be
 * pointed to, so this is that address.
 *
 * NO FIGURE IS TYPED HERE. Every price, threshold, carrier, cutoff and
 * transit time is read from config/funnel.ts, the same source the checkout
 * charges from and the product feed quotes (app/feeds/google.xml), so the
 * policy cannot promise a delivery the checkout does not give. A fact the
 * config does not hold renders nothing: with the delivery choice switched
 * off there is no carrier or transit time to state, so the page states none.
 * The prose restates what /returns and the FAQ already undertake and adds
 * no new term; change them together.
 */
export default function DeliveryPage() {
  const over = DELIVERY.mode === "threshold" ? DELIVERY.freeFromMinor : null;
  const choice = deliveryChoiceEnabled() && DELIVERY.mode !== "unknown";
  // Each option at the price charged below the threshold, and at or above it.
  const below = deliveryOptionsFor(0);
  const above = over !== null ? deliveryOptionsFor(over) : [];
  // The smallest pack that ships free on its own, if any does.
  const firstFreePack = BUNDLES.find((b) => shipsFree(b.priceMinor));

  const sections: LegalSection[] = [
    {
      heading: "Where we deliver",
      body: (
        <>
          <p>
            We deliver to addresses in the United Kingdom only. We do not deliver to addresses
            outside the United Kingdom.
          </p>
          <p>
            Your delivery address is collected at checkout, and the order is sent to the address
            given there. Please check it before you pay.
          </p>
        </>
      ),
    },
    {
      heading: "What delivery costs",
      body: choice ? (
        <>
          <p>
            You choose your delivery at checkout, and the charge is shown before you pay.
            {over !== null ? ` Orders of ${formatMinorShort(over)} or more are delivered free.` : ""}
          </p>
          <dl>
            {below.map(({ option, priceMinor }) => {
              const atThreshold = above.find((a) => a.option.id === option.id);
              return (
                <div key={option.id}>
                  <dt>
                    {option.label}: {option.carrier}
                  </dt>
                  <dd>
                    {capitalise(option.transit)}. <span className="tabular">{formatMinor(priceMinor)}</span>
                    {over !== null ? ` on orders under ${formatMinorShort(over)}` : ""}
                    {over !== null && atThreshold
                      ? atThreshold.priceMinor === 0
                        ? `, free on orders of ${formatMinorShort(over)} or more`
                        : `, ${formatMinor(atThreshold.priceMinor)} on orders of ${formatMinorShort(over)} or more`
                      : ""}
                    .
                  </dd>
                </div>
              );
            })}
          </dl>
          {over !== null && above.length > 0 ? (
            <p>
              An order of {formatMinorShort(over)} or more is sent by{" "}
              {above.map((a) => `${a.option.noun} (${a.option.carrier})`).join(" or ")}
              {above.every((a) => a.priceMinor === 0) ? " at no charge" : ""}.
              {firstFreePack
                ? ` The ${firstFreePack.vials}-vial pack and every larger pack qualify on their own.`
                : ""}
            </p>
          ) : null}
        </>
      ) : (
        <p>{flatCostLine(over)}</p>
      ),
    },
    ...(DELIVERY.dispatchLine
      ? [
          {
            heading: "When your order is dispatched",
            body: (
              <>
                <p>{DELIVERY.dispatchLine}</p>
                <p>
                  We do not dispatch at weekends or on bank holidays. An order placed then leaves on
                  the next working day. You get an email when your order is dispatched.
                </p>
              </>
            ),
          },
        ]
      : []),
    ...(choice
      ? [
          {
            heading: "How long delivery takes",
            body: (
              <>
                <dl>
                  {below.map(({ option }) => (
                    <div key={option.id}>
                      <dt>{option.label}</dt>
                      <dd>
                        {option.carrier}: {option.transit}.
                      </dd>
                    </div>
                  ))}
                </dl>
                <p>
                  Delivery times run from dispatch and count working days, Monday to Friday,
                  excluding bank holidays.
                  {nextDayOffered()
                    ? ` For next day, checkout shows the date your order will arrive before you pay; the cutoff is ${formatCutoffHour()} on a working day.`
                    : ""}
                </p>
                <p>
                  These are the carriers&rsquo; own delivery aims rather than guarantees. If a parcel
                  is late, see &ldquo;If your order does not arrive&rdquo; below.
                </p>
              </>
            ),
          },
        ]
      : []),
    {
      heading: "Tracking your order",
      body: (
        <p>
          When your order is dispatched we email you its tracking number, which starts showing
          updates once the carrier has your parcel. The order page linked from your emails shows
          the same progress, from paid to delivered.
        </p>
      ),
    },
    {
      heading: "How it is packaged",
      body: (
        <p>
          Each vial is sealed with a rubber stopper under a crimped aluminium collar and a flip-off
          cap, and packed to protect the glass in transit.
        </p>
      ),
    },
    {
      heading: "If your order does not arrive",
      body: (
        <>
          <p>
            <Link href="/contact">Contact us</Link> with your order number and we will investigate
            with the carrier. Goods lost in transit remain at our risk, and we will resend or refund
            at your choice.
          </p>
          <p>
            Deliveries that fail because the address you supplied was wrong or incomplete, or because
            the parcel went unclaimed, are not our responsibility, though we will always try to
            help.
          </p>
          <p>
            If an order arrives damaged, incomplete or is not what you ordered, tell us within{" "}
            {DAMAGE_REPORT_DAYS} days of delivery with photographs of the item and its packaging.
            The full position, including your right to cancel, is in our{" "}
            <Link href="/returns">returns and refunds policy</Link>.
          </p>
        </>
      ),
    },
  ];

  return (
    <LegalPage
      path="/delivery"
      title="Delivery"
      heading="BAC water delivery in the UK"
      intro="Where we deliver, what it costs, when your order leaves us and how long it takes to arrive."
      sections={sections}
    />
  );
}

/** "next working day if ordered by 2pm" → "Next working day if ordered by 2pm". */
function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The one delivery price, for while the customer has no choice of service. */
function flatCostLine(over: number | null): string {
  const shown = " The charge is shown at checkout before you pay.";
  switch (DELIVERY.mode) {
    case "free":
      return "UK delivery is free on every order.";
    case "flat":
      return DELIVERY.priceMinor !== null
        ? `UK delivery is ${formatMinorShort(DELIVERY.priceMinor)} per order.${shown}`
        : "Delivery is calculated at checkout, before payment.";
    case "threshold":
      if (over === null) return "Delivery is calculated at checkout, before payment.";
      return DELIVERY.priceMinor !== null
        ? `UK delivery is free on orders of ${formatMinorShort(over)} or more. Below that it is ${formatMinorShort(DELIVERY.priceMinor)} per order.${shown}`
        : `UK delivery is free on orders of ${formatMinorShort(over)} or more.`;
    default:
      return "Delivery is calculated at checkout, before payment.";
  }
}
