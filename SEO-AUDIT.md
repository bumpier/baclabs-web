# SEO audit: baclab.co.uk

22 December 2026. What was checked, what was wrong, and what happened to each problem.
"Fixed" means fixed and live on baclab.co.uk since 22 December 2026 (commit d6b607a).

## The short version

The site was already technically sound. The main gaps are outside the code: a stalled Merchant Center account, few outside signals of trust, and head searches split across several of our own pages.

## Where search traffic comes from

Google Search Console, 19 September to 19 December 2026, shop pages only.

| Page | Clicks | Impressions | Average position |
|---|---|---|---|
| Home | 78 | 1,031 | 13.8 |
| /safety-data-sheet | 12 | 118 | 7.1 |
| /bulk-bacteriostatic-water | 9 | 341 | 48.2 |
| /calculator | 8 | 1,093 | 7.4 |
| 10-vial pack | 3 | 249 | 27.6 |
| /contact | 1 | 113 | 5.8 |
| 5-vial pack | 0 | 258 | 10.6 |
| Single vial | 0 | 468 | 38.0 |
| 20-vial pack | 0 | 57 | 11.8 |
| /faq | 0 | 62 | 6.7 |

- About 51 clicks came from people searching for BacLab by name. Non-brand search traffic is small.
- The calculator gets the most impressions, but only 0.7% of them become clicks.
- "Bacteriostatic water uk" shows three of our pages: bulk (position 60), home (42) and the 10-vial pack (37).

## Problems found

| Severity | Problem | Status |
|---|---|---|
| High | Phones could scroll the home page 304px sideways, because of hidden labels in the review carousel. | Fixed |
| High | Structured data said we charge a return fee without giving the amount. Customers actually pay their own return postage. Search Console raises a warning on pack pages. | Fixed |
| High | The home page product photo was lazy-loaded, although it is the largest item on a phone screen. | Fixed |
| High | The calculator title did not mention the sums people search for. | Fixed |
| Medium | Pack prices had no start date in structured data (Search Console warning). | Fixed |
| Medium | Pack titles did not show the price per vial. | Fixed |
| Medium | Delivery description did not give any delivery prices. | Fixed |
| Medium | Generic headings on the delivery, FAQ, SDS, quality and contact pages. | Fixed |
| Medium | The calculator was only linked from the footer. | Fixed |
| Low | /favicon.ico returned 404; /shipping went to the home page; the About description was too long; the home page had no sitemap date. | Fixed |
| Medium | Cloudflare rewrites our email address inside pages. The FAQ page throws a React error on every load because of it, crawlers that do not run scripts see "[email protected]" where the address should be, and pages gain a link that returns 404. This was there before these changes and only shows on the live site. | Open: Cloudflare setting, see SEO-ROADMAP.md |
| Medium | Each page carries its CSS twice, a side effect of a Next.js setting. | Tested and kept, see SEO-RESULTS.md |
| Medium | On the FAQ page the cookie banner is the largest item and paints late. | Open |
| Medium | Google Tag Manager is the heaviest third-party script (161 KB). | Kept: ad tracking needs it |
| Low | http://www.baclab.co.uk takes two redirects instead of one. | Open: Cloudflare setting |
| Low | /about and /track were unknown to Google. Both were new that day. | Request indexing for /about |

## What was already right

All 21 sitemap pages load, can be indexed, point to themselves as canonical and have one main heading. Our own code has no broken internal links or orphan pages. Unknown addresses return a true 404. Images have alt text and sizes. Structured data parses. The product feed matches page prices.

## Limits

- Outside rankings and competitor keyword volumes were not bought, so none are quoted.
- Speed was measured in a lab, not on real visitors' phones.
- The project has no lint setup, so no lint check was run.
