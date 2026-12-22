import { customerKey } from "@/lib/finance/ledger";
import { countsAsOrder, orderKind } from "@/lib/plans/kinds";
import { saleTime } from "@/lib/saleTime";

interface CustomerOrder {
  id: string;
  brand: string;
  customerEmail: string;
  paidAt: Date | null;
  createdAt: Date;
}

/**
 * How many orders each listed order's customer had already bought, by order
 * id, for the "Previous customer" mark on /admin/orders. Orders with none are
 * left out. The same rule as finance's "Ordered before": the same email
 * within one brand (customerKey), counting sold sales only, so an unpaid,
 * cancelled or later order never makes anyone a previous customer.
 *
 * `sold` is every sold sale (SOLD_STATUSES, kind "sale"), and the
 * PastSale rows from before the database began, which finance does not have.
 * Plan boxes and
 * upgrade payments are not marked: they follow from an order already made.
 */
export function earlierOrderCounts(
  listed: readonly (CustomerOrder & { kind: string })[],
  sold: readonly CustomerOrder[]
): Map<string, number> {
  const byCustomer = new Map<string, { id: string; at: number }[]>();
  for (const o of sold) {
    if (!o.customerEmail.trim()) continue;
    const key = customerKey(o.customerEmail, o.brand);
    const entry = { id: o.id, at: saleTime(o).getTime() };
    const list = byCustomer.get(key);
    if (list) list.push(entry);
    else byCustomer.set(key, [entry]);
  }

  const counts = new Map<string, number>();
  for (const o of listed) {
    if (!countsAsOrder(orderKind(o.kind)) || !o.customerEmail.trim()) continue;
    const at = saleTime(o).getTime();
    // Two sales at the same moment: the lower id is first, as in firstOrders().
    const earlier = (byCustomer.get(customerKey(o.customerEmail, o.brand)) ?? []).filter(
      (s) => s.id !== o.id && (s.at < at || (s.at === at && s.id < o.id))
    ).length;
    if (earlier > 0) counts.set(o.id, earlier);
  }
  return counts;
}
