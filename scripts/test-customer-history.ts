/**
 * Tests for lib/customer-history.ts: which paid Stripe sessions count, and
 * which prove a mailing-list signup. Run with `npm run test:customer-history`.
 * Exits non-zero on any failure. No database and no Stripe.
 */
import { MAILING_LIST } from "@/config/funnel";
import { historyPeople, historyRow, repeatGaps, type HistoryRow, type PaidSession } from "@/lib/customer-history";

let failures = 0;
function check(name: string, condition: boolean) {
  if (condition) return;
  console.error(`  ✗ ${name}`);
  failures++;
}

const vial = { description: MAILING_LIST.welcomeLineName, amount_total: 0 };
const pack = { description: "BacLab 10ml x 5", amount_total: 1999 };
const session = (over: Partial<PaidSession> = {}): PaidSession => ({
  id: "cs_1",
  created: Date.UTC(2026, 9, 10) / 1000,
  status: "complete",
  payment_status: "paid",
  metadata: { orderId: "o1", bundleId: "five" },
  customer_email: null,
  customer_details: { email: "Sam@Example.test " },
  line_items: { data: [pack] },
  ...over,
});
const kind = (over: Partial<PaidSession>) => historyRow(session(over))?.kind;

check("no vial line: bought", kind({}) === "bought");
check("email normalised", historyRow(session())?.email === "sam@example.test");
check("vial and locked email: signed up", kind({ line_items: { data: [pack, vial] }, customer_email: "sam@example.test" }) === "signed_up");
check("vial without the lock: unproven", kind({ line_items: { data: [pack, vial] } }) === "vial_unproven");
check("vial, locked to another address: unproven", kind({ line_items: { data: [vial] }, customer_email: "other@example.test" }) === "vial_unproven");
check("locked email without the vial: bought", kind({ customer_email: "sam@example.test" }) === "bought");
check("a charged line of that name is no gift", kind({ line_items: { data: [{ ...vial, amount_total: 100 }] }, customer_email: "sam@example.test" }) === "bought");
check("unpaid left out", historyRow(session({ payment_status: "unpaid" })) === null);
check("expired left out", historyRow(session({ status: "expired" })) === null);
check("another shop's session left out", historyRow(session({ metadata: {} })) === null);
check("another brand left out", historyRow(session({ metadata: { orderId: "o1", brand: "gym" } })) === null);
check("BacLab's own brand counts", historyRow(session({ metadata: { orderId: "o1", brand: "baclab" } })) !== null);
check("no address left out", historyRow(session({ customer_details: null })) === null);

const row = (email: string, dayOfMonth: number, k: HistoryRow["kind"] = "bought"): HistoryRow => ({
  sessionId: `cs_${email}_${dayOfMonth}`,
  orderId: `o_${email}_${dayOfMonth}`,
  email,
  paidAt: new Date(Date.UTC(2026, 9, dayOfMonth)),
  kind: k,
});
const rows = [row("s.am@gmail.com", 20), row("sam+x@gmail.com", 1, "signed_up"), row("jo@example.test", 5)];
const people = historyPeople(rows);
check("one person per mailbox", people.length === 2);
const sam = people.find((p) => p.email === "sam+x@gmail.com");
check("strongest evidence kept, with its address", sam?.kind === "signed_up" && sam.orders === 2);
check("first and last order", sam?.firstOrder.getUTCDate() === 1 && sam.lastOrder.getUTCDate() === 20);
check("gap between a mailbox's orders", JSON.stringify(repeatGaps(rows)) === "[19]");

if (failures) {
  console.error(`${failures} failed`);
  process.exit(1);
}
console.log("customer history: all passed");
