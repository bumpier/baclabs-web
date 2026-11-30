import { merchantFeedXml } from "@/lib/merchant-feed";
import { canonicalOrigin } from "@/lib/site-url";

/**
 * /feeds/google.xml: the product feed Google Merchant Center fetches, one
 * item per pack page (lib/merchant-feed.ts). Add it in Merchant Center as a
 * scheduled fetch of this URL.
 *
 * Static, like the pack pages it describes: it reads only config, so it is
 * built with them and re-rendered on the storefront's own five-minute
 * revalidation. A price change therefore reaches the feed in the same
 * deploy that changes the page, which is what keeps Google from finding the
 * two in disagreement.
 *
 * BacLab's host only. A brand host is rewritten into its own tree by the
 * middleware, where this path does not exist.
 */
export const dynamic = "force-static";
export const revalidate = 300;

export function GET(): Response {
  return new Response(merchantFeedXml(canonicalOrigin()), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // A data file for Merchant Center, not a page for the search index.
      "X-Robots-Tag": "noindex",
    },
  });
}
