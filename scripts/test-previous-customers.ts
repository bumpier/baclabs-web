/**
 * Tests for lib/admin/previous-customers.ts: who /admin/orders marks as a
 * previous customer. Run with `npm run test:previous-customers`. Exits
 * non-zero on any failure. No database.
 */
import { earlierOrderCounts } from "@/lib/admin/previous-customers";

let failures = 0;
function check(name: string, condition: boolean) {
  if (condition) return;
  console.error(`  ✗ ${name}`);
  failures++;
}

const order = (id: string, day: number, over: { customerEmail?: string; brand?: string; kind?: string; paidAt?: Date | null } = {}) => ({
  id,
  brand: "baclab",
  customerEmail: "sam@example.test",
  kind: "sale",
  createdAt: new Date(Date.UTC(2026, 11, day)),
  paidAt: new Date(Date.UTC(2026, 11, day)) as Date | null,
  ...over,
});

const a = order("a", 1);
const b = order("b", 5, { customerEmail: " Sam@Example.test" });
const c = order("c", 9);
const counts = earlierOrderCounts([c, b, a], [b, c, a]);
check("first order not marked", !counts.has("a"));
check("second order: one before, whatever the email's case", counts.get("b") === 1);
check("third order: two before", counts.get("c") === 2);

check("another customer not marked", !earlierOrderCounts([order("d", 9, { customerEmail: "jo@example.test" })], [a]).size);
check("another brand's order is a first order there", !earlierOrderCounts([order("d", 9, { brand: "gym" })], [a]).size);
check("no email never matches", !earlierOrderCounts([order("d", 9, { customerEmail: "" })], [order("e", 1, { customerEmail: "" })]).size);
check("plan box not marked", !earlierOrderCounts([order("d", 9, { kind: "plan_box" })], [a]).size);
check("upgrade payment not marked", !earlierOrderCounts([order("d", 9, { kind: "plan_upgrade" })], [a]).size);
check("unpaid checkout by a past buyer marked", earlierOrderCounts([order("d", 9, { paidAt: null })], [a]).get("d") === 1);
check("a later sale does not mark an earlier order", !earlierOrderCounts([a], [c]).size);
const same = earlierOrderCounts([order("x", 3), order("y", 3)], [order("y", 3), order("x", 3)]);
check("same moment: only one is marked", !same.has("x") && same.get("y") === 1);

if (failures) {
  console.error(`${failures} failed`);
  process.exit(1);
}
console.log("previous customers: all passed");
