"use client";

import { useId } from "react";
import {
  BUNDLES,
  deliveryOptionsFor,
  formatMinor,
  formatMinorShort,
  freeDeliveryName,
  perVialMinor,
  remainingForFreeDeliveryMinor,
  shipsFree,
  type BundleId,
} from "@/config/funnel";
import { useFunnel, usePackQuery } from "@/components/funnel/FunnelState";

/**
 * The pack choice on the alternate home page (/home-b): a price list rather
 * than a grid of tiles. One row per pack, the per-vial price and the pack
 * price in aligned columns, so the drop in price per vial reads straight
 * down the page. It drives the same FunnelState as the current buy box, so
 * the checkout button, the upsell dialog and the mobile buy bar behave
 * exactly as they do on the home page.
 *
 * Real prices only. The struck-through "30% off" reference figure is left
 * out on purpose: SALE.referenceFrom is null, so it has never been charged.
 *
 * One badge, on the pack the config calls "Most popular"; the selected row
 * is the recommendation, so it needs no second badge.
 */
export function PriceSheet() {
  const { bundle, select } = useFunnel();
  usePackQuery();
  const legend = useId();

  return (
    <fieldset className="border-0 p-0">
      <legend id={legend} className="sr-only">
        Choose a pack
      </legend>
      <div
        aria-hidden="true"
        className="hidden grid-cols-[1fr_7rem_7.5rem] gap-x-4 border-b border-ink px-4 pb-2 text-sm text-ink-soft sm:grid"
      >
        <span>Pack</span>
        <span className="text-right">Per vial</span>
        <span className="text-right">Price</span>
      </div>
      <div role="radiogroup" aria-labelledby={legend} className="border-t border-ink sm:border-t-0">
        {BUNDLES.map((b) => {
          const selected = b.id === bundle.id;
          const free = shipsFree(b.priceMinor);
          return (
            <label
              key={b.id}
              className={[
                "relative grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 border-b border-line px-4 py-3 sm:grid-cols-[1fr_7rem_7.5rem]",
                "transition-colors duration-150",
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-brand",
                selected ? "bg-cta-tint" : "hover:bg-neutral",
              ].join(" ")}
              style={{ transitionTimingFunction: "var(--ease-out)" }}
            >
              {/* The selected row's left rule: the one place primary marks state. */}
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 w-1 ${selected ? "bg-brand" : "bg-transparent"}`}
              />
              <input
                type="radio"
                name="home-b-pack"
                value={b.id}
                checked={selected}
                onChange={() => select(b.id as BundleId)}
                className="sr-only"
              />
              <span className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${selected ? "border-brand" : "border-line-strong"}`}
                >
                  {selected ? <span className="h-2.5 w-2.5 rounded-full bg-brand" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-semibold text-ink">
                    <span className="tabular">{b.vials}</span> {b.vials === 1 ? "vial" : "vials"}
                    {b.label === "Most popular" ? (
                      <span className="ml-2 align-[1px] text-xs font-semibold text-brand-deep">Most popular</span>
                    ) : null}
                  </span>
                  {/* A phone has two columns: the per-vial price moves under
                      the pack name. */}
                  <span className="block text-xs text-ink-soft sm:hidden">
                    <span className="tabular">{formatMinor(perVialMinor(b))}</span> each
                    {free ? ", free next day" : ""}
                  </span>
                  {free ? (
                    <span className="hidden text-xs text-ink-soft sm:block">Free {freeDeliveryName()}</span>
                  ) : null}
                </span>
              </span>
              <span className="tabular hidden text-right text-base text-ink-soft sm:block">
                {formatMinor(perVialMinor(b))}
              </span>
              <span className="tabular text-right text-base font-semibold text-ink sm:text-lg">
                {formatMinor(b.priceMinor)}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * What delivery costs on the order as it stands, in one or two sentences.
 * Under the button on /home-b, where it explains the button's total.
 */
export function DeliveryNote() {
  const { totalMinor } = useFunnel();
  if (shipsFree(totalMinor)) {
    return (
      <p className="text-sm text-ink">
        <span className="font-semibold">Free {freeDeliveryName()}</span> on this order.
      </p>
    );
  }
  const options = deliveryOptionsFor(totalMinor);
  const remaining = remainingForFreeDeliveryMinor(totalMinor);
  return (
    <p className="text-sm text-ink-soft">
      {options.length > 0
        ? `Delivery on this order: ${options
            .map((o) => `${o.option.label.toLowerCase()} ${formatMinorShort(o.priceMinor)}`)
            .join(", or ")}. `
        : null}
      {remaining > 0 ? (
        <>
          Add <span className="tabular font-semibold text-ink">{formatMinor(remaining)}</span> for free{" "}
          {freeDeliveryName()}.
        </>
      ) : null}
    </p>
  );
}
