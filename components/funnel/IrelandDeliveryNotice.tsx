"use client";

import { IRELAND_DELIVERY_NOTE } from "@/lib/delivery-date";
import { useVisitorCountry } from "@/components/funnel/useVisitorCountry";

/**
 * For visitors on an Irish IP only (Republic of Ireland, "IE"; Northern
 * Ireland reads as GB): we ship from the UK, so no delivery option, next day
 * included, gets there the next day (the owner, 10 Dec 2026). Renders
 * nothing for everyone else, and nothing until the country is known.
 */
export function IrelandDeliveryNotice({ className = "" }: { className?: string }) {
  const country = useVisitorCountry();
  if (country !== "IE") return null;
  return (
    <p role="note" className={`rounded-control bg-brand-tint px-3 py-2 text-sm text-brand-deep ${className}`}>
      <span className="font-semibold">Ordering from Ireland?</span> {IRELAND_DELIVERY_NOTE}
    </p>
  );
}
