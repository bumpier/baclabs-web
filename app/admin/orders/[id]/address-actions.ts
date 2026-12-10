"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { prisma } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { parseAddress } from "@/lib/orderAddress";

/** Orders whose parcel has not left yet: the only ones worth correcting. */
const EDITABLE_STATUSES = ["pending", "paid", "packed"];
/** A label in either state was (or may have been) bought for the old address. */
const LIVE_LABEL_STATUSES = ["CREATED", "PENDING"];

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim().replace(/\s+/g, " ");

/**
 * Corrects the delivery address a customer typed wrongly at checkout. Only
 * the address changes; any other keys stored in the JSON are kept. Refused
 * once the parcel has gone, and while a label for the old address exists,
 * because the label is what the carrier delivers to.
 */
export async function updateOrderAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const orderId = z.string().uuid().safeParse(formData.get("orderId"));
  if (!orderId.success) return { error: "Order not found" };

  const order = await prisma.order.findUnique({
    where: { id: orderId.data },
    select: { id: true, status: true, shippingAddress: true, shipments: { select: { status: true } } },
  });
  if (!order) return { error: "Order not found" };
  if (!EDITABLE_STATUSES.includes(order.status)) {
    return { error: `This order is ${order.status}, so its address can no longer be changed here` };
  }
  if (order.shipments.some((s) => LIVE_LABEL_STATUSES.includes(s.status))) {
    return { error: "A label has been bought for the old address. Void it below first, then change the address." };
  }

  const line1 = field(formData, "line1");
  const line2 = field(formData, "line2");
  const city = field(formData, "city");
  const postalCode = field(formData, "postalCode").toUpperCase();
  const country = field(formData, "country").toUpperCase();

  if (!line1) return { error: "Enter the first line of the address" };
  if (!city) return { error: "Enter the town or city" };
  if (!/^[A-Z]{2}$/.test(country)) return { error: "Enter the country as a two-letter code, e.g. GB" };
  if (country === "GB" && !postalCode) return { error: "Enter the postcode" };
  if ([line1, line2, city, postalCode].some((v) => v.length > 200)) return { error: "One of the lines is too long" };

  let existing: Record<string, unknown> = {};
  try {
    existing = (parseAddress(order) as unknown as Record<string, unknown>) ?? {};
  } catch {
    // Unreadable JSON: replace it outright.
  }
  const next = { ...existing, line1, line2: line2 || null, city, postalCode: postalCode || null, country };

  await prisma.order.update({ where: { id: order.id }, data: { shippingAddress: JSON.stringify(next) } });
  console.info(`[admin] order ${order.id} address corrected`);

  revalidatePath(`/admin/orders/${order.id}`);
  revalidatePath("/admin/orders");
  return { success: "Address saved. The packing slip and the next label use it." };
}
