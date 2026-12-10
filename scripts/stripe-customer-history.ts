/**
 * Who bought from BacLab but is missing from the database, read from Stripe,
 * and which of them provably joined the mailing list (lib/customer-history.ts
 * has the rules). Orders already in the database are counted separately.
 *
 * Report only: nothing is changed in Stripe or the database, and nobody is
 * emailed. Being listed is NOT permission to email: unsubscribes from before
 * 6 Nov 2026 were lost with the old database.
 *
 *   docker compose -f /srv/baclab/docker-compose.yml exec -T baclab \
 *     npx tsx scripts/stripe-customer-history.ts [options]
 *
 *   --from 2026-09-01  the first UK day to read (default 2026-09-01)
 *   --csv              print the missing people as CSV on stdout (the counts
 *                      go to stderr), e.g. `... --csv > missing.csv`. It holds
 *                      customer emails: keep it out of the repo.
 */
import { prisma } from "@/lib/db";
import { getStripe } from "@/lib/payments/stripe";
import { parseDayKey, shopDayBounds } from "@/lib/saleTime";
import { toCsv } from "@/lib/csv";
import { historyPeople, historyRow, repeatGaps, type HistoryRow, type PaidSession } from "@/lib/customer-history";
import { canonicalEmail, normEmail } from "@/lib/mailing-list";
import { optedOutEmails } from "@/lib/opt-outs";
import { DEFAULT_BRAND } from "@/brands/types";

const args = process.argv.slice(2);
const csv = args.includes("--csv");
const i = args.indexOf("--from");
const from = parseDayKey(i >= 0 ? args[i + 1] : "2026-09-01");
if (!from) {
  console.error("--from takes a date, 2026-09-01.");
  process.exit(1);
}
const since = shopDayBounds(from).start;

const say = (line = "") => (csv ? console.error(line) : console.log(line));
const day = (d: Date) => d.toISOString().slice(0, 10);
const at = (list: number[], share: number) => list[Math.min(list.length - 1, Math.floor(list.length * share))];

async function main() {
  const rows: HistoryRow[] = [];
  let read = 0;
  let paid = 0;
  for await (const session of getStripe().checkout.sessions.list({
    limit: 100,
    created: { gte: Math.floor(since.getTime() / 1000) },
    expand: ["data.line_items"],
  })) {
    read++;
    if (session.status === "complete" && session.payment_status === "paid") paid++;
    const row = historyRow(session as unknown as PaidSession);
    if (row) rows.push(row);
  }

  const known = new Set((await prisma.order.findMany({ select: { id: true } })).map((o) => o.id));
  const missingRows = rows.filter((r) => !known.has(r.orderId));
  const missing = historyPeople(missingRows);
  // The same mailbox seen since: they are on the new database already.
  const subscribers = new Map(
    (await prisma.subscriber.findMany({ where: { brand: DEFAULT_BRAND }, select: { email: true, status: true } })).map(
      (s) => [canonicalEmail(s.email), s.status]
    )
  );
  const buyers = new Set(
    (
      await prisma.order.findMany({
        where: { brand: DEFAULT_BRAND, status: { notIn: ["pending", "cancelled"] }, customerEmail: { not: "" } },
        select: { customerEmail: true },
      })
    ).map((o) => canonicalEmail(o.customerEmail))
  );
  const optedOut = await optedOutEmails(DEFAULT_BRAND);

  const list = missing.map((p) => ({
    ...p,
    optedOut: optedOut.has(normEmail(p.email)) || subscribers.get(canonicalEmail(p.email)) === "unsubscribed",
    subscribedNow: subscribers.get(canonicalEmail(p.email)) === "subscribed",
    boughtSince: buyers.has(canonicalEmail(p.email)),
  }));
  const count = (kind: HistoryRow["kind"]) => list.filter((p) => p.kind === kind).length;

  say(`Stripe sessions read since ${from}: ${read}, of which paid: ${paid}`);
  say(`Paid BacLab orders: ${rows.length} (${rows.length - missingRows.length} in the database, ${missingRows.length} missing)`);
  if (missingRows.length) {
    const times = missingRows.map((r) => r.paidAt.getTime()).sort((a, b) => a - b);
    say(`Missing orders run from ${day(new Date(times[0]))} to ${day(new Date(times[times.length - 1]))}`);
  }
  say();
  say(`People behind the missing orders: ${list.length}`);
  say(`  signed up (free vial, signup email locked): ${count("signed_up")}`);
  say(`  free vial, signup not proven:               ${count("vial_unproven")}`);
  say(`  bought only:                                ${count("bought")}`);
  say(`Already known to the new database, among them:`);
  say(`  subscribed now: ${list.filter((p) => p.subscribedNow).length}`);
  say(`  bought since:   ${list.filter((p) => p.boughtSince).length}`);
  say(`  opted out:      ${list.filter((p) => p.optedOut).length}`);
  say();

  // Same-day second orders are top-ups, not restocks.
  const gaps = repeatGaps(rows).filter((g) => g >= 1);
  say(`Repeat orders a day or more apart (all paid orders): ${gaps.length}`);
  if (gaps.length) {
    say(`  days between them: a quarter within ${at(gaps, 0.25).toFixed(0)}, half within ${at(gaps, 0.5).toFixed(0)}, three quarters within ${at(gaps, 0.75).toFixed(0)}`);
  }
  say();
  say("Nothing was changed and nobody was emailed. Unsubscribes from before 6 Nov are not known.");

  if (csv) {
    process.stdout.write(
      toCsv(
        ["email", "evidence", "orders", "first_order", "last_order", "subscribed_now", "bought_since", "opted_out"],
        list.map((p) => [p.email, p.kind, p.orders, day(p.firstOrder), day(p.lastOrder), p.subscribedNow, p.boughtSince, p.optedOut])
      )
    );
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
