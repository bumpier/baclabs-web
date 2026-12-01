"use client";

import { useEffect, useRef } from "react";
import { trackEvent } from "@/lib/analytics";
import { mayLoadTrackers } from "@/lib/consent";
import { useConsent } from "@/components/consent/consent-core";
import { useCart } from "@/components/commerce/cart";

/**
 * One view_item (Meta's ViewContent) per view of a product page, naming the
 * pack the page leads with. It waits for consent, because a visitor who
 * takes longer over the cookie banner than trackEvent waits for the pixel
 * would otherwise never be counted. Renders nothing.
 */
export function ViewContentTracker({ sku }: { sku: string | null | undefined }) {
  const { storefront } = useCart();
  const consented = mayLoadTrackers(useConsent());
  const fired = useRef(false);

  useEffect(() => {
    if (!consented || fired.current) return;
    const pack = storefront.packs.find((p) => p.sku === sku);
    if (!pack) return;
    fired.current = true;
    trackEvent("view_item", {
      currency: storefront.currency,
      value: pack.priceMinor / 100,
      contentIds: [pack.sku],
      items: [{ item_id: pack.sku, item_name: `${pack.vials}-vial pack`, price: pack.priceMinor / 100, quantity: 1 }],
    });
  }, [consented, sku, storefront]);

  return null;
}
