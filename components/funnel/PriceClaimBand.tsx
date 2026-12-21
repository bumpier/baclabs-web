"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GUARANTEE, PRICE_CLAIM_HEADLINE, UK_STOCK_LINE } from "@/config/funnel";

/**
 * The big price claim, above the promotion band on every storefront page
 * (21 Dec 2026, Liam: "Big banners, Cheapest price in the UK, UK Stock Only").
 *
 * The claim always links to the beat-price terms (#guarantee on the home
 * page), the undertaking that backs it: see PRICE_MATCH_BADGE in
 * config/funnel.ts. Deep brand blue, a step darker than the promotion band
 * beneath it, so the two read as two bands without leaving the house palette.
 * Empty headline renders nothing.
 */
const HIDDEN_ON = ["/checkout", "/order-confirmation"];

export function PriceClaimBand() {
  const pathname = usePathname();
  if (!PRICE_CLAIM_HEADLINE || !GUARANTEE.body) return null;
  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  return (
    <section aria-label="Our price promise" className="no-print bg-brand-deep text-white">
      <div className="shell-wide flex flex-col items-center justify-center gap-2 py-4 text-center sm:flex-row sm:gap-6 sm:py-5">
        <Link
          href="/#guarantee"
          className="font-display text-[1.375rem] font-bold uppercase leading-none tracking-tight underline-offset-4 hover:underline sm:text-[2.25rem] lg:text-[2.75rem]"
        >
          {PRICE_CLAIM_HEADLINE}
        </Link>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {UK_STOCK_LINE ? (
            <span className="rounded-full bg-white px-3.5 py-1 text-sm font-bold uppercase tracking-wide text-brand-deep sm:text-base">
              {UK_STOCK_LINE}
            </span>
          ) : null}
          <Link href="/#guarantee" className="text-sm font-semibold text-white/90 underline underline-offset-2 sm:text-base">
            Found it cheaper? We&rsquo;ll beat it
          </Link>
        </div>
      </div>
    </section>
  );
}
