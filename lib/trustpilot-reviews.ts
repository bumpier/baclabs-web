/**
 * BacLab's 4 and 5-star Trustpilot reviews, for the home page's review cards
 * (components/funnel/TrustpilotReviewCards).
 *
 * Copied by hand from the public profile, not fetched: Trustpilot's API needs
 * a paid plan and its terms forbid automated scraping, so this list is
 * refreshed by reading the profile and editing it here.
 *
 *   https://uk.trustpilot.com/review/baclab.co.uk?stars=4&stars=5
 *
 * Rules for editing the list:
 *  - Words exactly as the reviewer wrote them (spacing aside). Never edit,
 *    shorten into a different meaning, or combine reviews.
 *  - 4 and 5 stars only, and the cards say so and link to every review, so
 *    the selection is never passed off as the whole picture (CMA guidance
 *    under the DMCC Act 2024 on presenting reviews selectively).
 *  - Never turned into AggregateRating or Review structured data: a chosen
 *    set would misstate the rating, and Google ignores self-serving
 *    third-party review markup.
 *  - `id` is Trustpilot's review id, so each card links to the review itself.
 *  - `publishedAt` is the date Trustpilot shows the review as posted.
 */

/** The lowest star rating shown. */
export const MIN_STARS = 4;
/** How many cards at most. */
export const MAX_REVIEWS = 6;

/** When the list was last checked against the profile (ISO date). */
export const REVIEWS_COPIED_ON = "2026-12-22";

export const TRUSTPILOT_PROFILE_URL = "https://uk.trustpilot.com/review/baclab.co.uk";

export interface TrustpilotReview {
  id: string;
  stars: 4 | 5;
  author: string;
  title: string;
  text: string;
  /** ISO date. */
  publishedAt: string;
}

export const TRUSTPILOT_REVIEWS: readonly TrustpilotReview[] = [
  {
    id: "6b29555567ba7d509a229f27",
    stars: 5,
    author: "Ray Mc Kenna",
    title: "Excellent service",
    text: "Excellent service. Very easy to deal with and customer care is excellent,  Highly recommended",
    publishedAt: "2026-12-21",
  },
  {
    id: "6b1735e3d5da9ee19bd86ea0",
    stars: 5,
    author: "Customer",
    title: "Super speedy delivery and well packaged…",
    text: "Super speedy delivery and well packaged product which was very competitively priced. I will definitely be using again",
    publishedAt: "2026-12-08",
  },
  {
    id: "6af10a8ad7c2d6b242cfa2b6",
    stars: 5,
    author: "Alan Kulis",
    title: "Very happy with order.",
    text: "Parcel came in 2 working days well wrapped. Would definitely be using again.  Very happy with order.",
    publishedAt: "2026-11-09",
  },
  {
    id: "6ae9b6b5a664278d4a31b1d8",
    stars: 5,
    author: "HZ",
    title: "Absolutely excellent it was literally…",
    text: "Absolutely excellent it was literally next day delivery and I ordered that night as well. Order with ease. ☺️",
    publishedAt: "2026-11-03",
  },
  {
    id: "6ace87cb10a20cf87e6db42f",
    stars: 5,
    author: "Irene",
    title: "Easy ordering and fast  delivery",
    text: "Really easy ordering system and everything arrived swiftly without any problems in secure discreet packaging",
    publishedAt: "2026-10-13",
  },
  {
    id: "6aabe1a980b5fc3f999a7d4a",
    stars: 5,
    author: "AM",
    title: "Quick delivery",
    text: "Quick delivery, came as described. Inexpensive compared to other brands and very helpful customer service",
    publishedAt: "2026-09-17",
  },
];

export interface TrustpilotReviewCard extends TrustpilotReview {
  url: string;
}

function tidy(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/**
 * The cards to show: 4–5 stars only, newest first, at most six. Trustpilot
 * fills a missing title with the review's opening words and "…"; that title
 * is dropped so the card does not say the same thing twice.
 */
export function reviewCards(list: readonly TrustpilotReview[] = TRUSTPILOT_REVIEWS): TrustpilotReviewCard[] {
  return list
    .filter((r) => r.stars >= MIN_STARS && r.stars <= 5 && tidy(r.author) && (tidy(r.title) || tidy(r.text)))
    .filter((r) => !Number.isNaN(Date.parse(r.publishedAt)))
    .slice()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_REVIEWS)
    .map((r) => {
      const text = tidy(r.text);
      let title = tidy(r.title);
      if (title.endsWith("…") && text.startsWith(title.slice(0, -1).trim())) title = "";
      return {
        ...r,
        author: tidy(r.author),
        title,
        text,
        url: /^[a-f0-9]{24}$/i.test(r.id) ? `https://uk.trustpilot.com/reviews/${r.id}` : TRUSTPILOT_PROFILE_URL,
      };
    });
}
