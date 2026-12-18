/**
 * Retrying labels the carrier refused by mistake.
 *
 * Royal Mail Tracked 48 through Nenix sometimes refuses a label with
 * "item hscode is need" (ORIGIN_CODE GET_HSCODE_FROM_CUSTOMERS), although
 * the HS code was sent. Between 11 and 17 Dec 2026 it did so four times,
 * and the same label went through unchanged each time it was tried again
 * later (order ab1c9c73: refused at 18:06, bought at 19:10). The rest of
 * the message reads "system error, please contact your carrier".
 *
 * So a paid order whose automatic label failed that way is tried again by
 * the tracking cron (app/api/cron/tracking, every 30 minutes), once the
 * last attempt is RETRY_AFTER_MINUTES old, up to MAX_ATTEMPTS labels in
 * all. Every other failure still waits for a person: a missing address or
 * a bad HS code would only fail the same way again.
 */
import { prisma } from "@/lib/db";
import { autoBuyLabel } from "@/lib/shipping/shipments";

/** The first try and two retries. */
export const MAX_ATTEMPTS = 3;
export const RETRY_AFTER_MINUTES = 10;

/** The carrier's mistaken refusal, as SmartTrack passes it on. */
export function isCarrierHiccup(error: string | null | undefined): boolean {
  if (!error) return false;
  return /GET_HSCODE_FROM_CUSTOMERS|item hscode is need/i.test(error);
}

export type FailedAttempt = { status: string; error: string | null; createdAt: Date };

/**
 * Whether an order's labels so far call for another try now. Every label
 * tried must have failed (an active or voided one means a person has it in
 * hand), the latest for the carrier's mistake, long enough ago, and fewer
 * than MAX_ATTEMPTS of them.
 */
export function shouldRetryLabel(attempts: readonly FailedAttempt[], now: Date): boolean {
  if (attempts.length === 0 || attempts.length >= MAX_ATTEMPTS) return false;
  if (attempts.some((a) => a.status !== "FAILED")) return false;
  const latest = attempts.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
  if (!isCarrierHiccup(latest.error)) return false;
  return now.getTime() - latest.createdAt.getTime() >= RETRY_AFTER_MINUTES * 60_000;
}

/** Try again the labels the carrier refused by mistake. Returns how many were tried. */
export async function retryRefusedLabels(now: Date = new Date()): Promise<number> {
  const orders = await prisma.order.findMany({
    where: { status: "paid", labelError: { not: null } },
    select: { id: true, shipments: { select: { status: true, error: true, createdAt: true } } },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  let tried = 0;
  for (const order of orders) {
    // Read from the failed label, which keeps the carrier's own words.
    if (!shouldRetryLabel(order.shipments, now)) continue;
    console.log(`[labels] retrying the label for order ${order.id} after the carrier's "item hscode is need"`);
    // Honours the Shipping page's automatic-labels switch and LIVE-only, and
    // records a fresh labelError if this try fails too.
    await autoBuyLabel(order.id);
    tried++;
  }
  return tried;
}
