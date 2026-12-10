import type { Prisma } from "@prisma/client";

/**
 * The search box on /admin/orders. Pure. It finds an order by its number,
 * or by the customer's email, name or postcode (orderSearchWhere).
 *
 * The order number typed into the box:
 *
 * An order's number is its id. It turns up in several forms, all accepted:
 *
 *   3f2b8c1e-9d4a-4e6b-8a7c-1b2c3d4e5f60   customer emails
 *   3F2B8C1E                               parcel label, admin pages
 *   ORD-3F2B8C1E, ORD:3F2B8C1E;SHELF:…     pick label (lib/inventory/scan.ts)
 *   3f2b8c1e9d4a4e6b8a7c1b2c3d4e5f60-1     SmartTrack (labelReference)
 *
 * The first few characters are enough, since a customer may read out part.
 */

/** Fewer characters than this match too many orders to be a search. */
export const ORDER_SEARCH_MIN = 4;

/** What the order's id starts with, or null when it cannot be a number. */
export function orderSearchPrefix(raw: string): string | null {
  const text = raw
    .replace(/[\x00-\x1f\x7f\s]/g, "")
    .replace(/[‐-―]/g, "-")
    .toLowerCase()
    .replace(/^order(reference|number|ref|no)?[.:]*/, "")
    .replace(/^#/, "")
    .replace(/^ord[-:]/, "")
    .split(";")[0]!
    // SmartTrack's attempt number, after the whole id.
    .replace(/^([0-9a-f]{32})-\d+$/, "$1");
  if (!/^[0-9a-f-]+$/.test(text)) return null;

  const hex = text.replace(/-/g, "");
  if (hex.length < ORDER_SEARCH_MIN || hex.length > 32) return null;
  const groups = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)];
  return groups.filter(Boolean).join("-");
}

/** Fewer characters than this, as text, match too many customers. */
export const TEXT_SEARCH_MIN = 3;

/** A UK postcode, typed with or without its space: "sw1a1aa", "SW1A 1AA". */
const POSTCODE = /^([a-z]{1,2}\d[a-z\d]?)\s*(\d[a-z]{2})$/i;

/**
 * The orders a search matches: the number's prefix, or the text inside the
 * customer's email, name or delivery address (so a postcode or a street).
 * SQLite's LIKE ignores case for ASCII. null when the text is too short to
 * search on and is not an order number either.
 */
export function orderSearchWhere(raw: string): Prisma.OrderWhereInput | null {
  const prefix = orderSearchPrefix(raw);
  const text = raw.trim().replace(/\s+/g, " ");
  const or: Prisma.OrderWhereInput[] = [];
  if (prefix) or.push({ id: { startsWith: prefix } });
  if (text.length >= TEXT_SEARCH_MIN) {
    or.push(
      { customerEmail: { contains: text } },
      { customerName: { contains: text } },
      { shippingAddress: { contains: text } }
    );
    // Stripe keeps the space in a postcode; the person searching may not.
    const postcode = POSTCODE.exec(text);
    if (postcode) {
      const spaced = `${postcode[1]} ${postcode[2]}`;
      if (spaced !== text) or.push({ shippingAddress: { contains: spaced } });
    }
  }
  return or.length > 0 ? { OR: or } : null;
}
