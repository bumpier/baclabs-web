/**
 * Copies BacLab sales missing from the database (it was started empty on
 * 6 Nov 2026) from Stripe into PastSale, so /admin/orders can mark those
 * customers as previous ones. lib/customer-history.ts decides what is a
 * BacLab sale; fully refunded ones are left out.
 *
 * Stripe is only read, and nobody is emailed. Previews unless --apply is
 * given. Safe to run again: sales already copied are skipped.
 *
 *   docker compose -f /srv/baclab/docker-compose.yml exec -T baclab \
 *     npx tsx scripts/import-past-sales.ts [--apply]
 */
import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import { getStripe } from "@/lib/payments/stripe";
import { shopDayBounds, shopDayKey } from "@/lib/saleTime";
import { historyRow, type PaidSession } from "@/lib/customer-history";
import { DEFAULT_BRAND } from "@/brands/types";

const apply = process.argv.includes("--apply");

function refunded(session: Stripe.Checkout.Session): boolean {
  const intent = session.payment_intent;
  if (!intent || typeof intent === "string") return false;
  const charge = intent.latest_charge;
  return Boolean(charge && typeof charge !== "string" && charge.refunded);
}

async function main() {
  const [orders, past] = await Promise.all([
    prisma.order.findMany({ select: { id: true } }),
    prisma.pastSale.findMany({ select: { id: true } }),
  ]);
  const known = new Set(orders.map((o) => o.id));
  const copied = new Set(past.map((p) => p.id));

  const found = new Map<string, { id: string; brand: string; email: string; paidAt: Date }>();
  let refunds = 0;
  for await (const session of getStripe().checkout.sessions.list({
    limit: 100,
    status: "complete",
    // The shop's first day of sales is after this, and the database has
    // everything since 6 Nov.
    created: {
      gte: Math.floor(shopDayBounds("2026-09-01").start.getTime() / 1000),
      lt: Math.floor(shopDayBounds("2026-11-07").start.getTime() / 1000),
    },
    expand: ["data.payment_intent.latest_charge"],
  })) {
    const row = historyRow(session as unknown as PaidSession);
    if (!row || known.has(row.orderId)) continue;
    if (refunded(session)) {
      refunds++;
      continue;
    }
    found.set(row.orderId, { id: row.orderId, brand: DEFAULT_BRAND, email: row.email, paidAt: row.paidAt });
  }

  const fresh = [...found.values()].filter((s) => !copied.has(s.id));
  const days = [...found.values()].map((s) => shopDayKey(s.paidAt)).sort();
  console.log(`Past sales in Stripe but not in the database: ${found.size}${days.length ? `, ${days[0]} to ${days.at(-1)}` : ""}`);
  console.log(`  refunded, left out: ${refunds}`);
  console.log(`  already copied:     ${found.size - fresh.length}`);
  console.log(`  to copy:            ${fresh.length}, from ${new Set(fresh.map((s) => s.email)).size} customers`);
  if (!apply) {
    console.log("Preview only. Run again with --apply to copy them.");
    return;
  }
  if (fresh.length) await prisma.pastSale.createMany({ data: fresh });
  console.log(`Copied. PastSale now holds ${await prisma.pastSale.count()}.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
