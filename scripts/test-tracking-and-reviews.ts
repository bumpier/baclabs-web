/**
 * Checks for the public order tracker (lib/order-tracking.ts) and the
 * Trustpilot review cards (lib/trustpilot-reviews.ts). No database, no
 * network: the pure parts only.  npx tsx scripts/test-tracking-and-reviews.ts
 */
import assert from "node:assert/strict";
import { buildTrackingView, extractOrderId, looksLikePartialRef } from "@/lib/order-tracking";
import { MAX_REVIEWS, MIN_STARS, reviewCards, TRUSTPILOT_REVIEWS, type TrustpilotReview } from "@/lib/trustpilot-reviews";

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

const review = (over: Partial<TrustpilotReview> & Record<string, unknown>) =>
  ({
    id: "6762f1a2b3c4d5e6f7a8b9c0",
    stars: 5,
    author: "Sam",
    title: "Fast delivery",
    text: "Arrived next day, well packed.",
    publishedAt: "2026-12-01",
    ...over,
  }) as TrustpilotReview;

test("the copied list holds only real-looking 4 and 5-star reviews", () => {
  assert.ok(TRUSTPILOT_REVIEWS.length > 0);
  const ids = new Set<string>();
  for (const r of TRUSTPILOT_REVIEWS) {
    assert.ok(r.stars >= MIN_STARS && r.stars <= 5, `${r.id} has ${r.stars} stars`);
    assert.match(r.id, /^[a-f0-9]{24}$/, `${r.author}'s id`);
    assert.match(r.publishedAt, /^\d{4}-\d{2}-\d{2}$/, `${r.id} date`);
    assert.ok(!ids.has(r.id), `${r.id} listed twice`);
    ids.add(r.id);
  }
  assert.equal(reviewCards().length, Math.min(TRUSTPILOT_REVIEWS.length, MAX_REVIEWS));
});

test("anything under 4 stars or malformed never becomes a card", () => {
  const out = reviewCards([
    review({}),
    review({ id: "a".repeat(24), stars: 3 as 4 }),
    review({ id: "b".repeat(24), author: " " }),
    review({ id: "c".repeat(24), title: "", text: "" }),
    review({ id: "d".repeat(24), publishedAt: "soon" }),
  ]);
  assert.deepEqual(out.map((r) => r.id), ["6762f1a2b3c4d5e6f7a8b9c0"]);
  assert.equal(out[0]!.url, "https://uk.trustpilot.com/reviews/6762f1a2b3c4d5e6f7a8b9c0");
});

test("newest first, at most six, Trustpilot's echo titles dropped", () => {
  const many = Array.from({ length: 10 }, (_, i) =>
    review({ id: String(i).padStart(24, "0"), publishedAt: `2026-10-${String(i + 10)}` })
  );
  const out = reviewCards(many);
  assert.equal(out.length, 6);
  assert.equal(out[0]!.publishedAt, "2026-10-19");
  const echo = reviewCards([review({ title: "Super speedy delivery and…", text: "Super speedy delivery and well packed" })])[0]!;
  assert.equal(echo.title, "");
  const kept = reviewCards([review({ title: "Easy ordering and fast  delivery " })])[0]!;
  assert.equal(kept.title, "Easy ordering and fast delivery");
});

console.log(`\n${passed} passed`);
