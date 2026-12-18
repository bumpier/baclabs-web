/**
 * LuxeVial's catalogue: few choices (1, 5, 10 and 20 vials, the same four
 * sizes as the beauty and gym brands sell), next-day delivery included on
 * every order, and never a promotion code.
 *
 * Prices are illustrative until confirmed. TODO(confirm) every figure
 * marked so before launch. Per-vial price falls as the pack grows
 * (scripts/test-brand-checkout.ts holds every catalogue to that).
 */
import { deliveryOptionById } from "@/config/funnel";
import type { BrandCatalogue } from "../types";

const NEXT_DAY = deliveryOptionById("next_day")!;

/**
 * Christmas 2026 (the owner, 18 Dec 2026): the bundles come down, the single
 * vial does not, so the deal is in buying more rather than in every vial.
 * It ends at midnight UK time at the end of 1 January 2027 (GMT, so the
 * same instant in UTC); from then the usual prices apply by themselves.
 */
const CHRISTMAS = { endsAt: "2027-01-02T00:00:00Z", name: "Christmas prices" } as const;

export const luxuryCatalogue: BrandCatalogue = {
  parentSku: "LUX-10ML",
  packs: [
    // TODO(confirm): all four prices.
    { id: "x1", sku: "LUX-10ML-X1", vials: 1, priceMinor: 799, label: "Single", available: true },
    { id: "x5", sku: "LUX-10ML-X5", vials: 5, priceMinor: 3499, offer: { ...CHRISTMAS, priceMinor: 2999 }, label: "Five", available: true },
    { id: "x10", sku: "LUX-10ML-X10", vials: 10, priceMinor: 6499, offer: { ...CHRISTMAS, priceMinor: 4999 }, label: "Ten", available: true },
    { id: "x20", sku: "LUX-10ML-X20", vials: 20, priceMinor: 11999, offer: { ...CHRISTMAS, priceMinor: 8999 }, label: "Twenty", available: true },
  ],
  addOns: [],
  delivery: {
    // Next day on every order at no charge: the markup carries Amazon's £5.
    // freeFromMinor 0 means every order is "over the threshold", so the one
    // option is always free. The same "next_day" id as BacLab's, so the
    // label buyer sends it by the services linked to next day.
    options: [{ ...NEXT_DAY, priceMinor: 0, overThreshold: "free" }],
    freeFromMinor: 0,
  },
  maxVials: 100,
  // Never: the brand does not discount by code. Offers are set on the packs above.
  allowPromotionCodes: false,
  collectBusinessDetails: false,
  // The plan's "gift option and note": printed on the packing slip, packed in the box.
  collectGiftNote: true,
};
