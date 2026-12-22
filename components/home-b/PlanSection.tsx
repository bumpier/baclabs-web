"use client";

import { planHeadline } from "@/components/funnel/buy/plans";
import { PlanCheckoutRow, PlanPicker, PlanPriceLine, usePlanChoice } from "@/components/funnel/buy/PlanPicker";
import { planDeliverySentence } from "@/config/plans";

/**
 * The monthly plans on the alternate home page (/home-b). On the current home
 * page they sit behind a switch at the top of the buy box, beside the one-time
 * packs, which puts a second decision in front of every first-time buyer.
 * Here they have a section of their own further down, for the people who
 * already know they use the product every month.
 *
 * Same picker, same price line and the same plan checkout as the buy box.
 */
export function PlanSection() {
  const { choice, setChoice, plan } = usePlanChoice();
  const headline = planHeadline();

  return (
    <section aria-labelledby="hb-plans" className="border-y border-line bg-neutral">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 id="hb-plans" className="text-3xl sm:text-4xl">
            Use it every month?
          </h2>
          <p className="measure mt-5 text-lg text-ink-soft">
            Pay for a few months in one go and we send a box each month.
            {headline ? ` ${headline}.` : ""}
          </p>
          <p className="measure mt-4 text-base text-ink-soft">{planDeliverySentence()}</p>
        </div>
        <div className="min-w-0 max-w-[32rem] lg:col-span-7">
          <PlanPriceLine plan={plan} />
          <div className="mt-6">
            <PlanPicker choice={choice} onChange={setChoice} />
          </div>
          <div className="mt-6">
            <PlanCheckoutRow plan={plan} />
          </div>
        </div>
      </div>
    </section>
  );
}
