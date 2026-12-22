import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAdmin, getAdminSession } from "@/lib/adminAuth";
import { formatPrice, type Currency } from "@/config/brand";
import { setOrderStatusAction } from "@/app/admin/actions";
import { LabelWarning } from "@/components/admin/LabelWarning";
import { TrackingWarning } from "@/components/admin/TrackingWarning";
import { LowStockWarning } from "@/components/admin/LowStockWarning";
import { STATUS_BADGE, STATUS_TABS, statusLabel } from "@/lib/order-status";
import { formatSaleClock, formatSaleDate, saleTime } from "@/lib/saleTime";
import { getInventoryMode } from "@/lib/inventory/mode";
import { PARCEL_KINDS } from "@/lib/plans/kinds";
import { adminBrandScope, ALL_BRANDS_SCOPE, brandParam, keepBrandParam, ordersWhere } from "@/lib/admin/brand-scope";
import { TEXT_SEARCH_MIN, orderSearchWhere } from "@/lib/admin/order-search";
import { brandChip } from "@/lib/admin/brand-chip";
import { BrandChip } from "@/components/admin/BrandChip";
import { providerLabel } from "@/lib/payments/config";
import { SOLD_STATUSES } from "@/lib/dailyTakings";
import { earlierOrderCounts } from "@/lib/admin/previous-customers";

export const dynamic = "force-dynamic";

// Pending orders are checkouts that were never paid, so they are not listed
// here. The nightly job deletes them once they can no longer be paid
// (lib/payments/abandoned.ts).
const STATUSES = ["all", ...STATUS_TABS] as const;

// What status a packer can advance an order to
const PACKER_NEXT_STATUS: Record<string, string | null> = {
  paid: "packed",
  packed: "shipped",
};

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; brand?: string; q?: string | string[] }>;
}) {
  await requireAdmin();
  const session = await getAdminSession();
  const isPacker = session?.role === "PACKER";

  const { status, brand: brandQuery, q: rawQuery } = await searchParams;
  const filter = STATUSES.includes(status as never) ? status : "all";
  const brand = await adminBrandScope(brandQuery);
  const keep = keepBrandParam(brandQuery);
  const pinned = brandParam(brandQuery);
  const q = ((Array.isArray(rawQuery) ? rawQuery[0] : rawQuery) ?? "").trim().slice(0, 500);
  const search = q ? orderSearchWhere(q) : null;

  const [orders, inventoryMode, sold, pastSales] = await Promise.all([
    prisma.order.findMany({
      // A search (order number, email, name or postcode) looks past the tab
      // and the brand scope, so it finds a customer's orders on every brand,
      // unpaid checkouts and plan upgrade payments included.
      where: q
        ? ordersWhere({ brand: ALL_BRANDS_SCOPE, AND: [search ?? { id: { in: [] } }] })
        : ordersWhere({
            brand,
            kind: { in: PARCEL_KINDS },
            status: filter && filter !== "all" ? filter : { not: "pending" },
          }),
      orderBy: { createdAt: "desc" },
      take: 200,
      // The active label, if any: "Label created" vs "Packed", and the latest
      // tracking. Never the label PDF.
      include: {
        shipments: { where: { status: "CREATED" }, select: { trackingEvent: true }, take: 1 },
        plan: { select: { months: true } },
      },
    }),
    getInventoryMode(),
    // Every sale's email, to mark customers who have bought before. One short
    // row per order sold, as on the finance page.
    prisma.order.findMany({
      where: ordersWhere({
        brand: q ? ALL_BRANDS_SCOPE : brand,
        status: { in: SOLD_STATUSES },
        kind: "sale",
        customerEmail: { not: "" },
      }),
      select: { id: true, brand: true, customerEmail: true, paidAt: true, createdAt: true },
    }),
    // Sales from before this database (scripts/import-past-sales.ts).
    prisma.pastSale.findMany({ orderBy: { paidAt: "asc" } }),
  ]);
  // Searching a whole email, as the "Previous customer" tag does, also says
  // when they bought before the orders listed here began.
  const pastForSearch = q ? pastSales.filter((p) => p.email === q.toLowerCase()) : [];
  if (q && orders.length === 1 && pastForSearch.length === 0) redirect(`/admin/orders/${orders[0]!.id}`);
  const earlierOrders = earlierOrderCounts(orders, [
    ...sold,
    ...pastSales.map((p) => ({ id: p.id, brand: p.brand, customerEmail: p.email, paidAt: p.paidAt, createdAt: p.paidAt })),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="eyebrow">Fulfilment</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl font-medium tracking-tight text-brand-deep">
          Orders
        </h1>
        {/* Only once orders have pick lists to scan — see lib/inventory/mode.ts. */}
        {inventoryMode === "warehouse" && (
          <Link href="/admin/orders/scan" className="btn-secondary">
            Scan station
          </Link>
        )}
      </div>

      <LabelWarning />
      <TrackingWarning />
      {!isPacker && <LowStockWarning />}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <Link
              key={s}
              href={keep(s === "all" ? "/admin/orders" : `/admin/orders?status=${s}`)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                !q && filter === s
                  ? "bg-brand text-white"
                  : "border border-line bg-white text-ink-soft hover:border-brand"
              }`}
            >
              {s === "all" ? "All" : statusLabel(s)}
            </Link>
          ))}
        </div>
        <form className="flex gap-2" action="/admin/orders">
          {pinned && <input type="hidden" name="brand" value={pinned} />}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Order no., email, name or postcode"
            aria-label="Search orders by number, email, name or postcode"
            autoComplete="off"
            spellCheck={false}
            className="w-72 rounded-full border border-line bg-white px-4 py-1.5 text-sm"
          />
          <button type="submit" className="btn-secondary">
            Search
          </button>
        </form>
      </div>

      {q && (
        <p className="mt-4 text-sm text-ink-soft">
          {orders.length > 0 ? `${orders.length === 200 ? "First 200 orders" : `${orders.length} ${orders.length === 1 ? "order" : "orders"}`} matching “${q}”, all brands and statuses. ` : null}
          <Link href={keep("/admin/orders")} className="link">
            Clear search
          </Link>
        </p>
      )}

      {pastForSearch.length > 0 && (
        <p className="mt-2 text-sm text-ink-soft">
          This customer also bought on{" "}
          <span className="font-semibold text-ink">{pastForSearch.map((p) => formatSaleDate(p.paidAt)).join(", ")}</span>, before
          order records here began. Those payments are in Stripe.
        </p>
      )}

      {orders.length === 0 ? (
        <p className="card mt-8 p-8 text-center text-sm text-ink-soft">
          {!q
            ? "No orders found."
            : search
              ? `No order matches “${q}”. Try the customer’s email, their postcode, or the order number from the parcel label.`
              : `Enter at least ${TEXT_SEARCH_MIN} characters.`}
        </p>
      ) : (
        <div className="card mt-8 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft">
                <th className="px-5 py-3 font-semibold">Brand</th>
                <th className="px-5 py-3 font-semibold">Order</th>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Customer</th>
                {!isPacker && <th className="px-5 py-3 font-semibold">Total</th>}
                <th className="px-5 py-3 font-semibold">Method</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {orders.map((o) => {
                const nextStatus = PACKER_NEXT_STATUS[o.status] ?? null;
                const label = o.shipments[0];
                const earlier = earlierOrders.get(o.id) ?? 0;
                return (
                  <tr key={o.id} className={earlier ? "bg-violet-50 hover:bg-violet-100/70" : "hover:bg-brand-tint/40"}>
                    <td className="px-5 py-3">
                      <BrandChip chip={brandChip(o.brand)} />
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">{o.id.slice(0, 8)}</td>
                    <td className="px-5 py-3 text-ink-soft">
                      {formatSaleDate(saleTime(o))}
                      <span className="block text-xs">{formatSaleClock(saleTime(o))}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-medium">{o.customerName}</span>
                      <span className="block text-xs text-ink-soft">{o.customerEmail}</span>
                      {earlier > 0 && (
                        <Link
                          href={`/admin/orders?q=${encodeURIComponent(o.customerEmail.trim())}`}
                          title="See all of this customer’s orders"
                          className="mt-1 inline-block whitespace-nowrap rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-800 hover:bg-violet-200"
                        >
                          Previous customer · {earlier} earlier {earlier === 1 ? "order" : "orders"}
                        </Link>
                      )}
                    </td>
                    {!isPacker && (
                      <td className="px-5 py-3 font-medium">
                        {formatPrice(o.totalAmount.toString(), o.currency as Currency)}
                      </td>
                    )}
                    <td className="px-5 py-3 capitalize text-ink-soft">{providerLabel(o.paymentMethod)}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                          STATUS_BADGE[o.status] ?? ""
                        }`}
                      >
                        {statusLabel(o.status, { hasLabel: Boolean(label) })}
                      </span>
                      {o.status === "shipped" && label?.trackingEvent && (
                        <span className="mt-1 block max-w-[14rem] truncate text-xs text-ink-soft" title={label.trackingEvent}>
                          {label.trackingEvent}
                        </span>
                      )}
                      {o.status === "paid" && o.labelError && (
                        <span className="mt-1 block text-xs font-semibold text-red-600" title={o.labelError}>
                          No label
                        </span>
                      )}
                      {o.planBox && o.plan ? (
                        <span className="mt-1 block text-xs font-semibold text-brand-deep">
                          Plan box {o.planBox}/{o.plan.months}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-3">
                        {isPacker && nextStatus && (
                          <form action={setOrderStatusAction}>
                            <input type="hidden" name="orderId" value={o.id} />
                            <input type="hidden" name="status" value={nextStatus} />
                            <button
                              type="submit"
                              className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white hover:bg-brand-deep"
                            >
                              Mark {statusLabel(nextStatus, { hasLabel: Boolean(label) }).toLowerCase()} →
                            </button>
                          </form>
                        )}
                        <Link
                          href={`/admin/orders/${o.id}`}
                          className="text-sm font-semibold text-brand hover:text-brand-deep"
                        >
                          View →
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
