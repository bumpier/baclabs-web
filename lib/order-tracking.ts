import { prisma } from "@/lib/db";
import { brandFor, DEFAULT_BRAND } from "@/brands/registry";
import { deliveryOptionById, dispatchNoticeAt } from "@/config/funnel";
import { formatDeliveryDay, nextDayDeadline, ukDayKey } from "@/lib/delivery-date";
import { parseTrackingNumbers } from "@/lib/shipping/shipments";
import { trackingLink } from "@/lib/shipping/carriers";

/**
 * The public "Track your order" page (app/(baclab)/(store)/track): an order
 * reference in, where the parcel is out.
 *
 * The reference is the order's UUID, which every order email gives as "Order
 * reference: …". A UUID is unguessable, and the order confirmation page
 * already opens on it alone, so nothing more is asked for. Even so this
 * returns no name, address, email or basket: only the stage, its dates and
 * the parcel's carrier and tracking number.
 *
 * BacLab's orders only, as on /order-confirmation: another brand's order does
 * not exist here.
 */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * The order reference in whatever the customer pasted: the bare reference,
 * "Order reference: …" copied from an email, or a link to the order page.
 */
export function extractOrderId(input: string | null | undefined): string | null {
  const m = (input ?? "").match(UUID);
  return m ? m[0].toLowerCase() : null;
}

/** True for what looks like only the start of a reference, e.g. "1A2B3C4D". */
export function looksLikePartialRef(input: string | null | undefined): boolean {
  const s = (input ?? "").trim();
  return s.length > 0 && /^#?[0-9a-f-]{4,35}$/i.test(s) && !UUID.test(s);
}

export type StepKey = "confirmed" | "preparing" | "on_its_way" | "delivered";

export interface TrackingStep {
  key: StepKey;
  label: string;
  done: boolean;
  /** When it happened, when known. */
  at: Date | null;
}

export type TrackingView =
  | { kind: "not_found" }
  | { kind: "awaiting_payment"; id: string; placedAt: Date }
  | { kind: "cancelled"; id: string; placedAt: Date }
  | {
      kind: "tracking";
      id: string;
      placedAt: Date;
      status: "paid" | "packed" | "shipped" | "delivered";
      steps: TrackingStep[];
      /** One line for the stage the order is at. */
      headline: string;
      detail: string;
      carrier: string;
      trackingNumber: string | null;
      trackingUrl: string | null;
      latestEvent: string | null;
      latestEventAt: Date | null;
      /** The carrier reported a delivery problem. */
      problem: boolean;
    };

type OrderRow = {
  id: string;
  brand: string;
  status: string;
  createdAt: Date;
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  deliveryOption: string | null;
};

type ShipmentRow = {
  createdAt: Date;
  trackingNumbers: string;
  carrierName: string;
  serviceName: string;
  trackingStage: string | null;
  trackingEvent: string | null;
  trackingEventAt: Date | null;
};

/** The view for one order and its live label. Pure, so it can be tested. */
export function buildTrackingView(order: OrderRow | null, parcel: ShipmentRow | null, now = new Date()): TrackingView {
  if (!order || brandFor(order.brand).id !== DEFAULT_BRAND) return { kind: "not_found" };
  const base = { id: order.id, placedAt: order.createdAt };
  if (order.status === "pending") return { kind: "awaiting_payment", ...base };
  if (order.status === "cancelled") return { kind: "cancelled", ...base };
  if (!["paid", "packed", "shipped", "delivered"].includes(order.status)) return { kind: "not_found" };
  const status = order.status as "paid" | "packed" | "shipped" | "delivered";

  const rank = { paid: 0, packed: 1, shipped: 2, delivered: 3 }[status];
  const steps: TrackingStep[] = [
    { key: "confirmed", label: "Order confirmed", done: true, at: order.paidAt ?? order.createdAt },
    { key: "preparing", label: "Being packed", done: rank >= 1, at: rank >= 1 ? (parcel?.createdAt ?? null) : null },
    { key: "on_its_way", label: "On its way", done: rank >= 2, at: rank >= 2 ? order.shippedAt : null },
    { key: "delivered", label: "Delivered", done: rank >= 3, at: rank >= 3 ? order.deliveredAt : null },
  ];

  const chosen = deliveryOptionById(order.deliveryOption);
  const number = parcel ? (parseTrackingNumbers(parcel.trackingNumbers)[0] ?? null) : null;
  const link = number ? trackingLink(number, parcel?.carrierName, parcel?.serviceName, chosen?.carrier) : null;
  const carrier = link?.carrier || chosen?.carrier || "";
  const via = carrier ? ` by ${carrier}` : "";

  // When it leaves, for an order paid from Friday's cutoff to Monday or over
  // a bank holiday, so a weekend wait reads as expected rather than late.
  const notice = order.paidAt && rank < 2 ? dispatchNoticeAt(order.paidAt) : null;
  const shipsOn = notice && ukDayKey(now) <= notice.dispatchDayKey ? formatDeliveryDay(notice.dispatchDayKey) : null;
  const nextDayDue =
    chosen?.id === "next_day" && order.paidAt && rank < 3
      ? formatDeliveryDay(nextDayDeadline(order.paidAt).deliveryDayKey)
      : null;
  const due = nextDayDue
    ? ` It is due ${nextDayDue}.`
    : chosen && chosen.id !== "next_day"
      ? ` Delivery usually takes ${chosen.transit}.`
      : "";

  let headline: string;
  let detail: string;
  if (status === "delivered") {
    headline = "Delivered";
    detail = `Your parcel has been delivered${via}.`;
  } else if (status === "shipped") {
    headline = "On its way";
    detail = `Your parcel is with ${carrier || "the carrier"}.${due}`;
  } else {
    headline = "Being prepared";
    detail = shipsOn
      ? `We have your order and it ships on ${shipsOn}${via}.${due}`
      : `We have your order and are getting it ready to send${via}.${due}`;
  }

  return {
    kind: "tracking",
    ...base,
    status,
    steps,
    headline,
    detail,
    carrier,
    // The number exists from the moment the label is bought; it only starts
    // moving once the carrier scans the parcel.
    trackingNumber: number,
    trackingUrl: link?.url ?? null,
    latestEvent: parcel?.trackingEvent?.trim() || null,
    latestEventAt: parcel?.trackingEventAt ?? null,
    problem: parcel?.trackingStage === "problem" && status !== "delivered",
  };
}

export async function getTrackingView(id: string): Promise<TrackingView> {
  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      brand: true,
      status: true,
      createdAt: true,
      paidAt: true,
      shippedAt: true,
      deliveredAt: true,
      deliveryOption: true,
    },
  });
  if (!order) return { kind: "not_found" };
  const parcel = ["packed", "shipped", "delivered"].includes(order.status)
    ? await prisma.shipment.findFirst({
        where: { orderId: order.id, status: "CREATED" },
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          trackingNumbers: true,
          carrierName: true,
          serviceName: true,
          trackingStage: true,
          trackingEvent: true,
          trackingEventAt: true,
        },
      })
    : null;
  return buildTrackingView(order, parcel);
}
