import type { Order } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ActionForm } from "@/components/admin/ActionForm";
import { addressLines, parseAddress, type Address } from "@/lib/orderAddress";
import { updateOrderAddressAction } from "@/app/admin/orders/[id]/address-actions";

function safeAddress(order: Order): Address | null {
  try {
    return parseAddress(order);
  } catch {
    return null;
  }
}

/**
 * The delivery address, with a form to correct it when the customer typed
 * it wrongly. Editable until the parcel ships and while no label is live.
 */
export async function OrderAddressEditor({ order }: { order: Order }) {
  const address = safeAddress(order);
  const liveLabels = await prisma.shipment.count({
    where: { orderId: order.id, status: { in: ["CREATED", "PENDING"] } },
  });
  const statusAllows = ["pending", "paid", "packed"].includes(order.status);

  return (
    <div className="card mt-4 p-6 text-sm">
      <p className="label">Delivery address</p>
      {order.customerName && <p className="mt-1 font-semibold">{order.customerName}</p>}
      {address ? (
        <p className="mt-1 whitespace-pre-line">{addressLines(address).join("\n")}</p>
      ) : (
        <p className="mt-1 text-ink-soft">No address yet</p>
      )}

      {statusAllows && liveLabels > 0 && (
        <p className="mt-3 text-ink-soft">To change the address, void the label below first.</p>
      )}

      {statusAllows && liveLabels === 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer font-semibold text-brand hover:text-brand-deep">Edit address</summary>
          <ActionForm action={updateOrderAddressAction} submitLabel="Save address" className="mt-3 space-y-3">
            <input type="hidden" name="orderId" value={order.id} />
            <div>
              <label className="label" htmlFor="addr-line1">Address line 1</label>
              <input id="addr-line1" name="line1" className="field w-full" defaultValue={address?.line1 ?? ""} required />
            </div>
            <div>
              <label className="label" htmlFor="addr-line2">Address line 2</label>
              <input id="addr-line2" name="line2" className="field w-full" defaultValue={address?.line2 ?? ""} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="addr-city">Town or city</label>
                <input id="addr-city" name="city" className="field w-full" defaultValue={address?.city ?? ""} required />
              </div>
              <div>
                <label className="label" htmlFor="addr-postcode">Postcode</label>
                <input id="addr-postcode" name="postalCode" className="field w-full font-mono uppercase" defaultValue={address?.postalCode ?? ""} />
              </div>
              <div>
                <label className="label" htmlFor="addr-country">Country</label>
                <input id="addr-country" name="country" className="field w-full font-mono uppercase" defaultValue={address?.country ?? "GB"} maxLength={2} required />
              </div>
            </div>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
