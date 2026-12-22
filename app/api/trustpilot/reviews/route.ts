import { brandFromHost, DEFAULT_BRAND } from "@/brands/registry";
import { getTrustpilotReviews } from "@/lib/trustpilot-reviews";

/**
 * BacLab's 4 and 5-star Trustpilot reviews, for the home page's review cards.
 *
 * A route rather than a server fetch in the page because the home page is
 * prerendered (force-static) and the API key is a runtime secret: the cards
 * load in the browser, so new reviews show within the hour without a rebuild.
 *
 * BacLab's profile only, so on another brand's host this answers empty.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const set =
    brandFromHost(req.headers.get("host")).id === DEFAULT_BRAND ? await getTrustpilotReviews() : null;
  return Response.json(set ?? { reviews: [] }, {
    headers: { "Cache-Control": "public, max-age=600, stale-while-revalidate=3600" },
  });
}
