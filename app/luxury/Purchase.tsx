"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useCart } from "@/components/commerce/cart";
import { PackPicker } from "@/components/commerce/PackPicker";
import { QuantityStepper } from "@/components/commerce/QuantityStepper";
import { formatGbp, type PackView } from "@/lib/commerce/view";
import { SEAL } from "@/brands/luxury/components/mark-paths";
import { PRODUCT } from "@/brands/luxury/copy/home";
import { GiftFields, sizeName, useBag } from "./Bag";

/**
 * The product page's purchase column, sticky beside the gallery on a wide
 * screen and under it on a phone: the name, the four sizes as a list with
 * their prices set small, the quantity, the gift option and its note, and
 * "Add to bag", which fills the kit's basket, presses the bag's seal and
 * opens the drawer, where the order is paid for.
 *
 * Every figure comes from the storefront view the root layout gave the
 * basket. Prices are never a saving or a per-vial figure: this brand does
 * not sell on price. While a pack's offer runs (Christmas 2026) its usual
 * price is struck through beside it, and one quiet line names the offer and
 * its last day; nothing more. The quiet service lines and the details below the
 * button are the server's (`children`), so they cost the browser nothing.
 */
export function Purchase({ brandName, children }: { brandName: string; children: ReactNode }) {
  const cart = useCart();
  const { storefront } = cart;
  const { setOpen, press } = useBag();
  // In the Christmas Sale the ten is chosen first, so the first price seen is a reduced one.
  const [sku, setSku] = useState<string | null>(
    (storefront.packs.find((p) => p.available && p.offer && p.vials === 10) ?? storefront.packs.find((p) => p.available))?.sku ?? null
  );
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState<string | null>(null);
  const pack = storefront.packs.find((p) => p.sku === sku) ?? null;
  const onRequest = storefront.packs.some((p) => !p.available);
  const addOns = storefront.addOns.filter((a) => a.available);
  const offer = storefront.packs.find((p) => p.available && p.offer)?.offer ?? null;

  return (
    <div className="lv-purchase">
      {storefront.packs.some((p) => p.available && p.offer) ? <p className="lv-badge">{PRODUCT.saleBadge}</p> : null}
      <h2 id="product-name" className="lv-purchase__name">
        {PRODUCT.name}
      </h2>
      <p className="lv-purchase__lede">{PRODUCT.lede}</p>
      <p className="lv-purchase__price" aria-live="polite">
        {pack ? <Price pack={pack} /> : ""}
        {pack && pack.wasMinor !== null ? <span className="lv-save">{PRODUCT.save(formatGbp(pack.wasMinor - pack.priceMinor).replace(".00", ""))}</span> : null}
      </p>
      {offer ? <p className="lv-purchase__offer">{PRODUCT.offer(offer.name, lastDay(offer.endsAt))}</p> : null}
      <p className="lv-purchase__intro">{PRODUCT.intro(brandName)}</p>

      <form
        className="lv-purchase__form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pack || !pack.available) return;
          cart.add(pack.sku, qty);
          press();
          setAdded(PRODUCT.added(sizeName(pack), qty));
          setOpen(true);
        }}
      >
        <PackPicker
          packs={storefront.packs}
          value={sku}
          onChange={(next) => {
            setSku(next);
            setAdded(null);
          }}
          legend={PRODUCT.sizes}
          classNames={{ fieldset: "lv-sizes", legend: "lv-label", list: "lv-sizes__list", option: "lv-size" }}
          renderPack={(p, { checked, disabled }) => (
            <>
              <svg viewBox="0 0 100 100" className="lv-size__seal" aria-hidden="true" focusable="false">
                <path d={SEAL.edge} className={checked ? "is-on" : undefined} />
              </svg>
              <span className="lv-size__name">
                {sizeName(p)}
                {p.wasMinor !== null && !disabled ? (
                  <span className="lv-size__pct">−{Math.floor(((p.wasMinor - p.priceMinor) / p.wasMinor) * 100)}%</span>
                ) : null}
              </span>
              {p.label ? (
                <span className="lv-size__vials">
                  {p.wasMinor !== null && !disabled ? <span className="lv-save lv-save--small">{PRODUCT.save(formatGbp(p.wasMinor - p.priceMinor).replace(".00", ""))}</span> : null}
                  {PRODUCT.vials(p.vials)}
                </span>
              ) : (
                <span />
              )}
              <span className="lv-size__price">{disabled ? PRODUCT.onRequest : <Price pack={p} />}</span>
            </>
          )}
        />
        {onRequest ? (
          <p className="lv-hint">
            {PRODUCT.requestNote}{" "}
            <Link href="/contact" className="lv-link">
              {PRODUCT.requestLink}
            </Link>
            .
          </p>
        ) : null}

        <QuantityStepper
          value={qty}
          onChange={setQty}
          max={storefront.limits.maxLineQty}
          label={PRODUCT.quantity}
          classNames={{
            root: "lv-stepper",
            label: "lv-label lv-stepper__label",
            input: "lv-stepper__input",
            button: "lv-stepper__btn",
          }}
        />

        {storefront.flags.giftNote ? <GiftFields maxLength={storefront.limits.maxGiftNote} /> : null}

        <button type="submit" className="lv-button lv-button--wide lv-button--split" disabled={!pack || !pack.available}>
          <span>{PRODUCT.add}</span>
          {pack && pack.available ? <span className="lv-button__price">{formatGbp(pack.priceMinor * qty)}</span> : null}
        </button>
        <p role="status" className="lv-status">
          {added ?? ""}
        </p>
      </form>

      {addOns.length > 0 ? (
        <section aria-label={PRODUCT.addOnsHeading} className="lv-addons">
          <ul>
            {addOns.map((a) => (
              <li key={a.sku}>
                <span>
                  {a.name}, {formatGbp(a.priceMinor)}
                  {a.contents ? <span className="lv-hint block">{a.contents}</span> : null}
                </span>
                <button
                  type="button"
                  className="lv-text-button"
                  onClick={() => {
                    cart.add(a.sku);
                    press();
                    setOpen(true);
                  }}
                >
                  {PRODUCT.addOnAdd}
                  <span className="sr-only"> {a.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {children}
    </div>
  );
}

/** A pack's price, with its usual price struck through before it while an offer runs. */
function Price({ pack }: { pack: PackView }) {
  if (pack.wasMinor === null) return <>{formatGbp(pack.priceMinor)}</>;
  return (
    <>
      <s className="lv-was">
        <span className="sr-only">{PRODUCT.was("")}</span>
        {formatGbp(pack.wasMinor)}
      </s>{" "}
      <span className="lv-now">{formatGbp(pack.priceMinor)}</span>
    </>
  );
}

/** An offer's last day, in UK time ("1 January"): the day before the instant it ends. */
function lastDay(endsAt: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" }).format(
    new Date(Date.parse(endsAt) - 1)
  );
}
