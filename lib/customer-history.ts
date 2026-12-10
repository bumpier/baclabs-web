import { canonicalEmail, normEmail } from "@/lib/mailing-list";
import { MAILING_LIST } from "@/config/funnel";
import { DEFAULT_BRAND } from "@/brands/types";

// What a paid Stripe checkout says about a customer whose order is missing
// from the database (it was started empty on 6 Nov 2026). Pure, so
// scripts/test-customer-history.ts can read the rules;
// scripts/stripe-customer-history.ts does the fetching.

/** The fields of a Stripe Checkout Session these rules read. */
export interface PaidSession {
  id: string;
  created: number; // seconds
  status: string | null;
  payment_status: string;
  metadata: Record<string, string> | null;
  /** Set only when checkout filled the address in, which is also what locks it. */
  customer_email: string | null;
  customer_details: { email: string | null } | null;
  line_items?: { data: { description: string | null; amount_total: number }[] };
}

export interface HistoryRow {
  sessionId: string;
  orderId: string;
  email: string;
  paidAt: Date;
  /**
   * signed_up: the £0 welcome line AND the address locked to the subscriber's,
   *   so the person who paid is the person who signed up.
   * vial_unproven: the £0 line without the lock (an email link's cookie), so
   *   the payer may be someone else.
   * bought: no welcome line.
   */
  kind: "signed_up" | "vial_unproven" | "bought";
}

/** A paid BacLab shop order, or null for anything else on the Stripe account. */
export function historyRow(s: PaidSession): HistoryRow | null {
  if (s.status !== "complete" || s.payment_status !== "paid") return null;
  const orderId = s.metadata?.orderId;
  if (!orderId) return null; // not this shop's checkout
  // Sessions from before brands existed carry no brand: they are BacLab's.
  if ((s.metadata?.brand ?? DEFAULT_BRAND) !== DEFAULT_BRAND) return null;
  const email = normEmail(s.customer_details?.email ?? s.customer_email ?? "");
  if (!email) return null;

  const vial = (s.line_items?.data ?? []).some(
    (l) => l.description === MAILING_LIST.welcomeLineName && l.amount_total === 0
  );
  const locked = s.customer_email !== null && normEmail(s.customer_email) === email;
  const kind = !vial ? "bought" : locked ? "signed_up" : "vial_unproven";
  return { sessionId: s.id, orderId, email, paidAt: new Date(s.created * 1000), kind };
}

export interface HistoryPerson {
  email: string;
  kind: HistoryRow["kind"];
  orders: number;
  firstOrder: Date;
  lastOrder: Date;
}

const RANK = { bought: 0, vial_unproven: 1, signed_up: 2 } as const;

/** One entry per mailbox, with the strongest evidence any of its orders gives. */
export function historyPeople(rows: HistoryRow[]): HistoryPerson[] {
  const people = new Map<string, HistoryPerson>();
  for (const r of [...rows].sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime())) {
    const key = canonicalEmail(r.email);
    const p = people.get(key);
    if (!p) {
      people.set(key, { email: r.email, kind: r.kind, orders: 1, firstOrder: r.paidAt, lastOrder: r.paidAt });
      continue;
    }
    p.orders++;
    p.lastOrder = r.paidAt;
    if (RANK[r.kind] > RANK[p.kind]) {
      p.kind = r.kind;
      p.email = r.email; // the address that signed up
    }
  }
  return [...people.values()];
}

/** Days between each order and the same mailbox's next one, ascending. */
export function repeatGaps(rows: HistoryRow[]): number[] {
  const times = new Map<string, number[]>();
  for (const r of rows) {
    const key = canonicalEmail(r.email);
    times.set(key, [...(times.get(key) ?? []), r.paidAt.getTime()]);
  }
  const gaps: number[] = [];
  for (const list of times.values()) {
    list.sort((a, b) => a - b);
    for (let i = 1; i < list.length; i++) gaps.push((list[i] - list[i - 1]) / 86_400_000);
  }
  return gaps.sort((a, b) => a - b);
}
