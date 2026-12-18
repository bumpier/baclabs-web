import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { bundleById } from "@/config/funnel";
import { DEFAULT_BRAND } from "@/brands/types";

/**
 * Meta Purchase event — the pure half. No network, no database, so it can be
 * tested with a tsx script (scripts/test-meta-capi.ts) like lib/consent.ts.
 * The sender is lib/meta-capi.ts.
 *
 * ONE PURCHASE, TWO REPORTS. The confirmation page fires the Pixel's
 * Purchase in the browser, and fulfillPaidOrder() sends the same Purchase
 * from the server through the Conversions API, so a customer who closes the
 * tab before the page loads is still counted. Meta keeps one of the two only
 * when they share an event id, which is why the id, the value and the content
 * ids all come from this file for BOTH sides.
 *
 * CONSENT. The server event only goes out for an order whose customer had
 * accepted tracking on the cookie banner at checkout. The banner promises
 * that a refusal sends Meta nothing; going round the browser does not change
 * that promise.
 */

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

/**
 * The event id shared by the Pixel and the Conversions API.
 *
 * Derived from the order id rather than equal to it: the order id is the only
 * key to /order-confirmation/<id>, which shows the customer's email address,
 * so it is never handed to Meta.
 */
export function purchaseEventId(orderId: string): string {
  return `purchase_${sha256(`baclab-purchase:${orderId}`).slice(0, 32)}`;
}

/**
 * Meta's `external_id`: one stable reference per customer, so Meta can tie
 * this customer's purchases together across devices and repeat orders (Meta
 * favours it over the `_fbp` cookie, which expires).
 *
 * The customer here is their email address — there is no account — so the id
 * is a hash of the normalised email with a fixed prefix, so it is a different
 * value from the `em` hash rather than the same field sent twice.
 * Brand-neutral on purpose: the four brands share BacLab's dataset, and one
 * person buying from two of them is one customer.
 *
 * Server only. Meta requires the same external_id on every channel that sends
 * one, and the browser Pixel takes it only in its base code, which runs on
 * every page before the customer is known; so the browser sends none, which
 * is consistent, rather than a different one.
 */
export function customerExternalId(email: string): string {
  const normalised = normaliseEmail(email);
  return normalised ? sha256(`baclab-customer:${normalised}`) : "";
}

/**
 * How long after payment the order page still reports the browser Purchase.
 *
 * The page is not only the "thank you" screen: every order email (confirmed,
 * shipped, delivered) links back to it, and the tracker's once-only guard is
 * per browser tab. Meta merges a repeat with the same event id for 48 hours
 * only, so a customer following "Track your order" two days on was counted as
 * a second sale, on a day with no order behind it. A day is long enough for
 * the customer who pays and comes back later, and stays inside Meta's window,
 * so any repeat it does allow still merges with the first report.
 */
export const BROWSER_PURCHASE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Whether an order page shown at `now` should report the Purchase from the
 * browser. An order with no paid time (older rows) goes by when it was placed.
 */
export function browserPurchaseDue(
  order: { paidAt: Date | null; createdAt: Date },
  now: Date = new Date()
): boolean {
  const since = (order.paidAt ?? order.createdAt).getTime();
  return now.getTime() - since < BROWSER_PURCHASE_WINDOW_MS;
}

/**
 * What the customer was actually charged, in pence: delivery included,
 * promotion codes applied. Orders paid before amountPaidMinor existed fall
 * back to the goods total, the only figure they recorded.
 */
export function paidMinor(order: {
  amountPaidMinor: number | null;
  totalAmount: { toString(): string };
}): number {
  return order.amountPaidMinor ?? Math.round(Number(order.totalAmount.toString()) * 100);
}

/**
 * A line's content id, from the order itself: the SKU recorded on the line
 * when there is one (how other brands' checkouts write their lines). BacLab's
 * lines record a bundle of BacLab's own catalogue instead, so its ids stay
 * exactly as they were ("baclab-10ml-x5", parent "baclab-10ml"). BacLab's
 * catalogue is never consulted for another brand's order: its SKU names
 * would land in that brand's dataset.
 */
function contentId(item: { sku?: unknown; bundleId?: string }, brand: string): string {
  if (typeof item.sku === "string" && item.sku) return item.sku;
  if (brand === DEFAULT_BRAND) {
    const bundle = item.bundleId ? bundleById(item.bundleId) : undefined;
    return bundle?.sku ?? item.bundleId ?? "baclab-10ml";
  }
  // The shared, unbranded vial (the neutral VIAL-10ML stock every pack is built from).
  return item.bundleId ?? "vial-10ml";
}

/**
 * One content entry per order line, keyed by its SKU (contentId). Free vials
 * staff promised (lib/vial-gifts.ts) are left out: nothing was bought.
 * `brand` is the order's (Order.brand); left out, BacLab.
 */
export function purchaseContents(itemsJson: string, brand: string = DEFAULT_BRAND): { id: string; quantity: number }[] {
  let items: unknown;
  try {
    items = JSON.parse(itemsJson);
  } catch {
    return [];
  }
  if (!Array.isArray(items)) return [];
  return items.filter((raw) => (raw as { gift?: unknown })?.gift !== true).map((raw) => {
    const item = raw as { sku?: unknown; bundleId?: string; bundleQty?: number };
    return {
      id: contentId(item, brand),
      quantity: item.bundleQty ?? 1,
    };
  });
}

// ── Normalisation ──────────────────────────────────────────────────
// Meta matches customers by hashing what it holds and comparing hashes, so
// each field must be normalised exactly as Meta's customer-information
// parameters specify before it is hashed, or it never matches.

export function normaliseEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Digits only, with the country code and no leading zero or "+". */
export function normalisePhone(raw: string, country: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  // A UK number typed nationally, e.g. 07700 900123.
  if (country.toUpperCase() === "GB" && digits.startsWith("0")) return `44${digits.slice(1)}`;
  return digits;
}

/** Lowercase letters only: names and towns lose spaces and punctuation. */
export function normaliseLetters(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^\p{L}\p{M}]/gu, "");
}

export function normalisePostcode(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  return { first: parts[0] ?? "", last: parts.length > 1 ? parts[parts.length - 1]! : "" };
}

// ── Checkout-time attribution ──────────────────────────────────────
// The webhook arrives from Stripe's servers, so the customer's IP, browser
// and Meta cookies can only be read while the customer's own request is in
// hand, at checkout.

const FBP = /^fb\.\d\.\d{10,16}\.\d{1,24}$/;
const FBC = /^fb\.\d\.\d{10,16}\.[\w-]{1,500}$/;

export function readMetaCookies(cookieHeader: string | null): { fbp: string | null; fbc: string | null } {
  let fbp: string | null = null;
  let fbc: string | null = null;
  for (const part of (cookieHeader ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    let value = part.slice(eq + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      continue;
    }
    if (name === "_fbp" && FBP.test(value)) fbp = value;
    if (name === "_fbc" && FBC.test(value)) fbc = value;
  }
  return { fbp, fbc };
}

export interface CheckoutAttribution {
  trackingConsent: boolean;
  clientIp: string | null;
  clientUserAgent: string | null;
  fbp: string | null;
  fbc: string | null;
}

/**
 * What to store on a new order. Without consent nothing is kept — not just
 * not sent — so an order never holds identifiers it has no use for.
 */
export function attributionFor(
  consented: boolean,
  request: { cookie: string | null; userAgent: string | null; ip: string | null }
): CheckoutAttribution {
  if (!consented) {
    return { trackingConsent: false, clientIp: null, clientUserAgent: null, fbp: null, fbc: null };
  }
  const ip = request.ip?.trim() ?? "";
  return {
    trackingConsent: true,
    clientIp: isIP(ip) ? ip : null,
    clientUserAgent: request.userAgent?.trim().slice(0, 512) || null,
    ...readMetaCookies(request.cookie),
  };
}

// ── The event ──────────────────────────────────────────────────────

export interface PurchaseOrder {
  id: string;
  /** Order.brand. Left out, BacLab. */
  brand?: string;
  items: string;
  totalAmount: { toString(): string };
  amountPaidMinor: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  trackingConsent: boolean;
  clientIp: string | null;
  clientUserAgent: string | null;
  fbp: string | null;
  fbc: string | null;
}

export interface MetaServerEvent {
  event_name: "Purchase";
  event_time: number;
  event_id: string;
  action_source: "website";
  event_source_url: string;
  user_data: Record<string, string>;
  custom_data: {
    currency: "GBP";
    value: number;
    content_type: "product";
    content_ids: string[];
    contents: { id: string; quantity: number }[];
    num_items: number;
  };
}

/**
 * The Conversions API Purchase for a paid order, or null when it must not be
 * sent: no consent, or no user agent (which Meta requires on website events,
 * and which a consenting checkout always records).
 */
export function buildPurchaseEvent(
  order: PurchaseOrder,
  opts: { eventTime: number; eventSourceUrl: string }
): MetaServerEvent | null {
  if (!order.trackingConsent || !order.clientUserAgent) return null;

  let address: { city?: string; country?: string; postalCode?: string } = {};
  try {
    address = order.shippingAddress ? JSON.parse(order.shippingAddress) : {};
  } catch {
    // An unreadable address only costs match quality.
  }
  const country = address.country ?? "";
  const { first, last } = splitName(order.customerName);

  const user_data: Record<string, string> = {};
  const hashed = (key: string, value: string) => {
    if (value) user_data[key] = sha256(value);
  };
  hashed("em", normaliseEmail(order.customerEmail));
  hashed("ph", normalisePhone(order.customerPhone, country));
  hashed("fn", normaliseLetters(first));
  hashed("ln", normaliseLetters(last));
  hashed("ct", normaliseLetters(address.city ?? ""));
  hashed("zp", normalisePostcode(address.postalCode ?? ""));
  hashed("country", /^[a-z]{2}$/i.test(country) ? country.toLowerCase() : "");
  // Already a SHA-256 (see customerExternalId), so not hashed again.
  const externalId = customerExternalId(order.customerEmail);
  if (externalId) user_data.external_id = externalId;
  // These four are sent as they are: Meta requires them unhashed.
  user_data.client_user_agent = order.clientUserAgent;
  if (order.clientIp) user_data.client_ip_address = order.clientIp;
  if (order.fbp) user_data.fbp = order.fbp;
  if (order.fbc) user_data.fbc = order.fbc;

  const contents = purchaseContents(order.items, order.brand ?? DEFAULT_BRAND);
  return {
    event_name: "Purchase",
    event_time: opts.eventTime,
    event_id: purchaseEventId(order.id),
    action_source: "website",
    event_source_url: opts.eventSourceUrl,
    user_data,
    custom_data: {
      currency: "GBP",
      value: paidMinor(order) / 100,
      content_type: "product",
      content_ids: contents.map((c) => c.id),
      contents,
      num_items: contents.reduce((sum, c) => sum + c.quantity, 0),
    },
  };
}
