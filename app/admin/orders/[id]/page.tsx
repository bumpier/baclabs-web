import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAdminSession, requireAdmin } from "@/lib/adminAuth";
import { setOrderStatusAction } from "@/app/admin/actions";
import { PrintButton } from "@/components/PrintButton";
import { PackingSlip } from "@/components/admin/PackingSlip";
import { OrderFulfilment } from "@/components/admin/OrderFulfilment";
import { OrderAddressEditor } from "@/components/admin/OrderAddressEditor";
import { SubmitButton } from "@/components/forms";
import { SHOP_TIME_ZONE, formatSaleDateTime } from "@/lib/saleTime";
import { statusLabel } from "@/lib/order-status";
import { brandChip } from "@/lib/admin/brand-chip";
import { BrandChip } from "@/components/admin/BrandChip";
import { providerLabel } from "@/lib/payments/config";
import { DEFAULT_BRAND } from "@/brands/types";
import { giftNoteFrom } from "@/lib/commerce/gift-note";

export const dynamic = "force-dynamic";

const NEXT_ACTIONS: Record<string, { status: string; label: string }[]> = {
  pending: [{ status: "cancelled", label: "Cancel order" }],
  paid: [
    { status: "shipped", label: "Mark as shipped" },
    { status: "cancelled", label: "Cancel order" },
  ],
  // Where an order lands once its label is bought — on payment, usually.
  // Tracking moves it on from here by itself (lib/shipping/tracking-sync.ts).
  packed: [
    { status: "shipped", label: "Mark as shipped" },
    { status: "cancelled", label: "Cancel order" },
  ],
  shipped: [{ status: "delivered", label: "Mark as delivered" }],
  delivered: [],
  cancelled: [],
};

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      emailLogs: { orderBy: { sentAt: "asc" } },
      plan: { select: { id: true, months: true } },
    },
  });
  if (!order) notFound();

  const [session, labels] = await Promise.all([
    getAdminSession(),
    prisma.shipment.count({ where: { orderId: order.id, status: "CREATED" } }),
  ]);
  const isUpgradePayment = order.kind === "plan_upgrade";
  const actions = isUpgradePayment ? [] : NEXT_ACTIONS[order.status] ?? [];
  // Box 1 of a plan (its purchase order, or an upgraded original): cancelling
  // the order releases its stock but leaves the plan running.
  const planBoxOne = order.plan && order.planBox === 1 && actions.some((a) => a.status === "cancelled") ? order.plan : null;
  const chip = brandChip(order.brand);
  const giftNote = order.brand === DEFAULT_BRAND ? null : giftNoteFrom(order.notes);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      {/* Admin controls — hidden when printing */}
      <div className="no-print">
        <p className="eyebrow">Order detail</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex flex-wrap items-center gap-3 font-display text-2xl font-medium tracking-tight text-brand-deep">
            <span>
              Order <span className="font-mono text-lg">{order.id.slice(0, 8)}</span>
            </span>
            <span className="flex items-center gap-2 font-sans text-sm font-medium text-ink-soft">
              <BrandChip chip={chip} />
              <span aria-hidden="true">{chip.name}</span>
            </span>
          </h1>
          <div className="flex flex-wrap gap-3">
            {actions.map((a) => (
              <form key={a.status} action={setOrderStatusAction}>
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="status" value={a.status} />
                {/* Disables while pending, so a double click cannot send it twice. */}
                <SubmitButton className={a.status === "cancelled" ? "btn-secondary" : "btn-primary"}>
                  {a.label}
                </SubmitButton>
              </form>
            ))}
            <PrintButton />
            <Link href={`/admin/orders/${order.id}/label`} className="btn-secondary">
              Print postage label
            </Link>
          </div>
        </div>
        {planBoxOne && (
          <p className="alert-note mt-3">
            Cancelling this order does not cancel the plan.{" "}
            <Link href={`/admin/plans/${planBoxOne.id}`} className="link">
              Cancel the plan on its page
            </Link>
          </p>
        )}
        <p className="mt-2 text-sm text-ink-soft">
          {order.paidAt ? (
            <>
              Sold <span className="font-semibold text-ink">{formatSaleDateTime(order.paidAt)}</span>{" "}
              UK time
            </>
          ) : (
            <>Not paid · checkout started {formatSaleDateTime(order.createdAt)} UK time</>
          )}
          {/* Checkout recovery (lib/payments/recovery.ts). */}
          {order.recoveredAt ? (
            <> · <span className="font-semibold text-ink">recovered by email</span></>
          ) : order.recoveryEmailSentAt ? (
            <> · reminder emailed {formatSaleDateTime(order.recoveryEmailSentAt)}</>
          ) : null}
          {order.shippedAt && (
            <>
              {" "}
              · shipped <span className="font-semibold text-ink">{formatSaleDateTime(order.shippedAt)}</span>
            </>
          )}
          {order.deliveredAt && (
            <>
              {" "}
              · delivered <span className="font-semibold text-ink">{formatSaleDateTime(order.deliveredAt)}</span>
            </>
          )}
          {order.status === "delivered" && !order.deliveredAt && <> · delivered (date not known)</>}
        </p>
        {order.plan && (
          <p className="mt-1 text-sm text-ink-soft">
            {order.planBox
              ? `Plan box ${order.planBox} of ${order.plan.months}`
              : "Plan upgrade payment: nothing to send"}{" "}
            <Link href={`/admin/plans/${order.plan.id}`} className="link">
              View plan
            </Link>
          </p>
        )}

        {order.status === "paid" && order.labelError && (
          <p role="alert" className="card mt-6 border-red-200 bg-red-50 p-5 text-sm text-red-700">
            <span className="font-semibold">The label could not be bought automatically:</span>{" "}
            {order.labelError}
          </p>
        )}

        <dl className="card mt-6 grid gap-4 p-6 text-sm sm:grid-cols-4">
          <div>
            <dt className="label">Status</dt>
            <dd className="font-semibold">{statusLabel(order.status, { hasLabel: labels > 0 })}</dd>
          </div>
          <div>
            <dt className="label">Payment</dt>
            <dd className="capitalize">{providerLabel(order.paymentMethod)}</dd>
          </div>
          <div>
            <dt className="label">Gateway ref</dt>
            <dd className="font-mono text-xs">{order.paymentRef ?? "—"}</dd>
          </div>
          <div>
            <dt className="label">Provider</dt>
            <dd className="capitalize">{providerLabel(order.paymentProvider)}</dd>
          </div>
        </dl>
        {/* Cancelling never refunds, for any provider. A brand's card order
            is BacLab's Stripe account's, refunded there as BacLab's are, so
            it shows exactly as they do. A brand moved to PayPal is refunded
            in that brand's own PayPal account; nothing here calls Stripe
            for it. */}
        {order.paymentProvider === "paypal" && order.paidAt ? (
          <p className="alert-note mt-3">
            Cancelling this order does not refund it. Refund it in {chip.name}&rsquo;s PayPal account, transaction{" "}
            <span className="font-mono">{order.paymentRef}</span>. PayPal&rsquo;s refund notice is then added to the notes below.
          </p>
        ) : null}

        {/* A gift order: the buyer's note, which the packing slip below
            prints, so the packer knows it goes in the box. */}
        {giftNote ? (
          <div className="card mt-4 p-6 text-sm">
            <p className="label">Gift note</p>
            <p className="mt-1 whitespace-pre-wrap">{giftNote}</p>
            <p className="mt-1 text-ink-soft">Printed on the packing slip below, which goes in the box, so the slip shows no prices.</p>
          </div>
        ) : null}

        {/* A brand order's notes: a trade buyer's company and VAT number,
            a gift note, and any refund or reversal PayPal has reported. */}
        {order.brand !== DEFAULT_BRAND && order.notes ? (
          <div className="card mt-4 p-6 text-sm">
            <p className="label">Notes</p>
            <p className="mt-1 whitespace-pre-wrap">{order.notes}</p>
          </div>
        ) : null}

        <div className="card mt-4 p-6 text-sm">
          <p className="label">Emails sent</p>
          {order.emailLogs.length === 0 ? (
            <p className="mt-1 text-ink-soft">None yet</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {order.emailLogs.map((e) => (
                <li key={e.id}>
                  <span className="font-medium capitalize">{e.type}</span>{" "}
                  <span className="text-ink-soft">
                    → {e.recipient} ·{" "}
                    {e.sentAt.toLocaleString("en-GB", {
                      timeZone: SHOP_TIME_ZONE,
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!isUpgradePayment && <OrderAddressEditor order={order} />}

        {!isUpgradePayment && <OrderFulfilment order={order} isPacker={session?.role === "PACKER"} />}
      </div>

      {/* Packing slip — the only thing that prints */}
      {!isUpgradePayment && (
        <div className="mt-8">
          <PackingSlip order={order} />
        </div>
      )}
    </div>
  );
}
