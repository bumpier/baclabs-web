"use client";

import { useEffect, useState } from "react";
import type { TrustpilotReviewSet } from "@/lib/trustpilot-reviews";
import { TrustpilotLogoLink } from "@/components/funnel/TrustpilotLogoLink";

/**
 * Review cards for the home page, filled from Trustpilot by
 * /api/trustpilot/reviews (lib/trustpilot-reviews.ts). 4 and 5-star reviews
 * only.
 *
 * Renders NOTHING until there is at least one such review: no skeleton, no
 * empty state, because the home page is static and an empty frame would show
 * on every visit before the API key is set.
 *
 * The heading line says plainly that these are the 4 and 5-star reviews and
 * links to all of them on Trustpilot, so the selection is never presented as
 * the overall picture.
 */

/** Trustpilot's own star colours: 5 stars dark green, 4 light green. */
const STAR_COLOUR: Record<number, string> = { 5: "#00b67a", 4: "#73cf11" };

function Stars({ count }: { count: number }) {
  const fill = STAR_COLOUR[count] ?? "#00b67a";
  return (
    <span className="flex gap-0.5" role="img" aria-label={`Rated ${count} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center"
          style={{ backgroundColor: i <= count ? fill : "#dcdce6" }}
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="#fff">
            <path d="M12 2.5l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.7l7.1-.6z" />
          </svg>
        </span>
      ))}
    </span>
  );
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function TrustpilotReviewCards() {
  const [set, setSet] = useState<TrustpilotReviewSet | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/trustpilot/reviews", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: TrustpilotReviewSet | null) => {
        if (data && Array.isArray(data.reviews) && data.reviews.length > 0) setSet(data);
      })
      .catch(() => {
        // Offline or blocked: the section simply stays away.
      });
    return () => ctrl.abort();
  }, []);

  if (!set) return null;

  return (
    <section className="section" aria-labelledby="tp-cards-heading">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 id="tp-cards-heading" className="text-2xl">
            What buyers say on Trustpilot
          </h2>
          <p className="mt-2 text-sm text-ink-soft">
            Our latest 4 and 5-star reviews.{" "}
            <a href={set.profileUrl} target="_blank" rel="noopener noreferrer" className="link">
              {set.totalReviews ? (
                <>
                  Read all <span className="tabular">{set.totalReviews}</span>{" "}
                  {set.totalReviews === 1 ? "review" : "reviews"}
                </>
              ) : (
                "Read every review"
              )}
            </a>
          </p>
        </div>
        <TrustpilotLogoLink />
      </div>

      <ul className="-mx-5 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {set.reviews.map((r) => (
          <li
            key={r.id}
            className="flex w-[85%] shrink-0 snap-start flex-col rounded-panel border border-line bg-surface p-5 sm:w-auto"
          >
            <Stars count={r.stars} />
            {r.title ? <h3 className="mt-3 text-base font-semibold text-ink">{r.title}</h3> : null}
            {r.text ? <p className="mt-2 text-sm text-ink-soft">{r.text}</p> : null}
            <p className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pt-4 text-xs text-ink-soft">
              <span>
                <span className="font-medium text-ink">{r.author}</span> ·{" "}
                <time dateTime={r.createdAt}>{DATE.format(new Date(r.createdAt))}</time>
              </span>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="link">
                {r.truncated ? "Read more" : "On Trustpilot"}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
