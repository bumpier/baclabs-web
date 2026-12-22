"use client";

import { useSyncExternalStore } from "react";
import { nextDayOffered } from "@/config/funnel";
import { dayAfter, formatCutoffHour, formatWeekday, nextDayDeadline, ukDayKey } from "@/lib/delivery-date";

/**
 * The next-day promise as one sentence, for the alternate home page
 * (/home-b). The current page shows a ticking hours/minutes/seconds clock in
 * a tall blue band; here the same deadline is a line of text under the
 * headline, to the minute, so it informs without flickering.
 *
 * The server and the first client render show the standing rule ("Order by
 * 2pm on a working day…"), so the static HTML is never wrong; the shopper's
 * own clock takes over after hydration.
 */

// Twice a minute is plenty for a figure shown to the minute.
function subscribe(onTick: () => void) {
  const t = setInterval(onTick, 30_000);
  return () => clearInterval(t);
}
const nowMinutes = () => Math.floor(Date.now() / 60_000);
const serverMinutes = () => null;

function duration(ms: number): string {
  const total = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function DeliveryClock({ className = "" }: { className?: string }) {
  const minute = useSyncExternalStore(subscribe, nowMinutes, serverMinutes);
  if (!nextDayOffered()) return null;

  const cutoff = formatCutoffHour();
  if (minute === null) {
    return (
      <p className={className}>
        Order by {cutoff} on a working day for next-day delivery.
      </p>
    );
  }

  const now = new Date(minute * 60_000);
  const d = nextDayDeadline(now);
  const arrives =
    d.deliveryDayKey === dayAfter(ukDayKey(now)) ? "tomorrow" : formatWeekday(d.deliveryDayKey);

  if (d.dispatchedToday) {
    return (
      <p className={className}>
        Order in the next{" "}
        <strong className="tabular font-semibold text-ink">{duration(d.cutoff.getTime() - now.getTime())}</strong> for
        next-day delivery <strong className="font-semibold text-ink">{arrives}</strong>.
      </p>
    );
  }
  return (
    <p className={className}>
      Order now for dispatch {formatWeekday(d.dispatchDayKey)} and next-day delivery{" "}
      <strong className="font-semibold text-ink">{arrives}</strong>.
    </p>
  );
}
