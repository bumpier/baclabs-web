import { brand } from "@/config/brand";
import { reviewCards } from "@/lib/trustpilot-reviews";
import { TrustpilotLogoLink } from "@/components/funnel/TrustpilotLogoLink";

/**
 * Review cards for the home page: a chosen set of BacLab's 4 and 5-star
 * Trustpilot reviews, copied into lib/trustpilot-reviews.ts. Rendered on the
 * server, so they are in the static home page with no fetch.
 *
 * Renders NOTHING when the list is empty.
 *
 * The "selection of our 4 and 5-star reviews" line under the heading was
 * removed at the owner's request (22 Dec 2026). The Trustpilot logo beside
 * the heading and each card's "On Trustpilot" link still lead to the full
 * profile.
 *
 * On the home page the cards sit inside the buy section, straight after the
 * buy box (22 Dec 2026): reviews are what a buyer checks before paying, and
 * they used to start five screens down. `className` replaces the `.section`
 * wrapper there, so the block takes its spacing from the grid it is in.
 *
 * The line under the cards asks buyers for a review. It replaced a separate
 * "Bought from us?" section with Trustpilot's collector widget, which took a
 * screen of its own to say the same thing. The wording asks neutrally and
 * offers nothing: Trustpilot removes incentivised reviews, and an
 * incentivised review that does not say so is a fake review under the DMCC
 * Act 2024.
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

export function TrustpilotReviewCards({
  className = "section",
}: {
  /** Wrapper classes. Defaults to a full page section. */
  className?: string;
}) {
  const reviews = reviewCards();
  if (reviews.length === 0) return null;

  return (
    <section id="reviews" className={`scroll-mt-24 ${className}`} aria-labelledby="tp-cards-heading">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h2 id="tp-cards-heading" className="text-2xl">
          What buyers say on Trustpilot
        </h2>
        <TrustpilotLogoLink />
      </div>

      <ul className="relative -mx-5 mt-6 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {reviews.map((r) => (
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
                <time dateTime={r.publishedAt}>{DATE.format(new Date(`${r.publishedAt}T12:00:00Z`))}</time>
              </span>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="link">
                On Trustpilot
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </li>
        ))}
      </ul>

      {brand.reviews.url ? (
        <p className="mt-4 text-sm text-ink-soft">
          Bought from us? Tell other buyers how it went, good or bad.{" "}
          <a href={brand.reviews.url} target="_blank" rel="noopener noreferrer" className="link">
            Leave a review on Trustpilot
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      ) : null}
    </section>
  );
}
