/**
 * Checks for the public order tracker (lib/order-tracking.ts) and the
 * Trustpilot review cards (lib/trustpilot-reviews.ts). No database, no
 * network: the pure parts only.  npx tsx scripts/test-tracking-and-reviews.ts
 */
import assert from "node:assert/strict";
import { buildTrackingView, extractOrderId, looksLikePartialRef } from "@/lib/order-tracking";
import { parseBusinessUnit, parseReviews } from "@/lib/trustpilot-reviews";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

const ID = "1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";

test("extracts the reference from what customers paste", () => {
  assert.equal(extractOrderId(ID), ID);
  assert.equal(extractOrderId(`  Order reference: ${ID.toUpperCase()} `), ID);
  assert.equal(extractOrderId(`https://baclab.co.uk/order-confirmation/${ID}?paid=stripe`), ID);
  assert.equal(extractOrderId("1A2B3C4D"), null);
  assert.equal(extractOrderId(""), null);
});

test("spots a partial reference", () => {
  assert.equal(looksLikePartialRef("1A2B3C4D"), true);
  assert.equal(looksLikePartialRef("#1a2b3c4d"), true);
  assert.equal(looksLikePartialRef(ID), false);
  assert.equal(looksLikePartialRef("hello there"), false);
});

const order = {
  id: ID,
  brand: "baclab",
  status: "paid",
  createdAt: new Date("2026-12-15T10:00:00Z"),
  paidAt: new Date("2026-12-15T10:01:00Z"),
  shippedAt: null as Date | null,
  deliveredAt: null as Date | null,
  deliveryOption: null as string | null,
};
const parcel = {
  createdAt: new Date("2026-12-15T10:02:00Z"),
  trackingNumbers: JSON.stringify(["AB123456789GB"]),
  carrierName: "Royal Mail",
  serviceName: "Tracked 48",
  trackingStage: "in_transit" as string | null,
  trackingEvent: "Item received at Royal Mail" as string | null,
  trackingEventAt: new Date("2026-12-15T18:00:00Z") as Date | null,
};
const now = new Date("2026-12-16T09:00:00Z");

test("unknown and other-brand orders are not found", () => {
  assert.equal(buildTrackingView(null, null, now).kind, "not_found");
  assert.equal(buildTrackingView({ ...order, brand: "gym" }, null, now).kind, "not_found");
});

test("pending and cancelled orders say so and nothing more", () => {
  assert.equal(buildTrackingView({ ...order, status: "pending" }, null, now).kind, "awaiting_payment");
  assert.equal(buildTrackingView({ ...order, status: "cancelled" }, null, now).kind, "cancelled");
});

test("a paid order shows step one only", () => {
  const v = buildTrackingView(order, null, now);
  assert.equal(v.kind, "tracking");
  if (v.kind !== "tracking") return;
  assert.deepEqual(v.steps.map((s) => s.done), [true, false, false, false]);
  assert.equal(v.trackingNumber, null);
  assert.equal(v.headline, "Being prepared");
});

test("a shipped order shows the parcel and carrier link", () => {
  const v = buildTrackingView(
    { ...order, status: "shipped", shippedAt: new Date("2026-12-15T18:00:00Z") },
    parcel,
    now
  );
  if (v.kind !== "tracking") throw new Error("expected tracking");
  assert.deepEqual(v.steps.map((s) => s.done), [true, true, true, false]);
  assert.equal(v.trackingNumber, "AB123456789GB");
  assert.ok(v.trackingUrl?.includes("AB123456789GB"));
  assert.equal(v.headline, "On its way");
  assert.equal(v.problem, false);
  // Nothing personal leaks into the view.
  const json = JSON.stringify(v);
  for (const k of ["email", "address", "customerName", "items"]) assert.ok(!json.includes(k), k);
});

test("a carrier problem is flagged until delivered", () => {
  const p = { ...parcel, trackingStage: "problem" };
  const shipped = buildTrackingView({ ...order, status: "shipped" }, p, now);
  assert.equal(shipped.kind === "tracking" && shipped.problem, true);
  const delivered = buildTrackingView({ ...order, status: "delivered" }, p, now);
  assert.equal(delivered.kind === "tracking" && delivered.problem, false);
});

const PROFILE = "https://uk.trustpilot.com/review/baclab.co.uk";
const review = (over: Record<string, unknown>) => ({
  id: "6762f1a2b3c4d5e6f7a8b9c0",
  stars: 5,
  title: "Fast delivery",
  text: "Arrived next day, well packed.",
  createdAt: "2026-12-01T10:00:00Z",
  consumer: { displayName: "Sam" },
  ...over,
});

test("only 4 and 5-star reviews survive, whatever the API sends", () => {
  const out = parseReviews(
    { reviews: [review({}), review({ id: "a".repeat(24), stars: 4 }), review({ id: "b".repeat(24), stars: 3 }), review({ id: "c".repeat(24), stars: 1 })] },
    PROFILE
  );
  assert.deepEqual(out.map((r) => r.stars), [5, 4]);
  assert.equal(out[0]!.url, "https://uk.trustpilot.com/reviews/6762f1a2b3c4d5e6f7a8b9c0");
});

test("malformed reviews are dropped, long ones clipped", () => {
  assert.deepEqual(parseReviews(null, PROFILE), []);
  assert.deepEqual(parseReviews({ reviews: "nope" }, PROFILE), []);
  assert.equal(parseReviews({ reviews: [review({ consumer: {} })] }, PROFILE).length, 0);
  assert.equal(parseReviews({ reviews: [review({ stars: "5" })] }, PROFILE).length, 0);
  assert.equal(parseReviews({ reviews: [review({ title: "", text: "" })] }, PROFILE).length, 0);
  const long = parseReviews({ reviews: [review({ text: "word ".repeat(200) })] }, PROFILE)[0]!;
  assert.ok(long.truncated && long.text.length <= 321 && long.text.endsWith("…"));
});

test("at most six cards", () => {
  const many = Array.from({ length: 10 }, (_, i) => review({ id: String(i).padStart(24, "0") }));
  assert.equal(parseReviews({ reviews: many }, PROFILE).length, 6);
});

test("business unit totals read defensively", () => {
  assert.deepEqual(parseBusinessUnit({ numberOfReviews: { total: 12 }, score: { trustScore: 4.6 } }), {
    totalReviews: 12,
    trustScore: 4.6,
  });
  assert.deepEqual(parseBusinessUnit(null), { totalReviews: null, trustScore: null });
});

console.log(`\n${passed} passed`);
