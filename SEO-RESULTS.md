# SEO results: baclab.co.uk

22 December 2026. Live on baclab.co.uk since 13:01 that day (commit d6b607a). Speed figures are from local production builds. It is too early for any ranking or traffic change to report.

## Implemented

- **Calculator:** now covers four sums: concentration, volume to add, C1V1 = C2V2 stock dilutions, and % w/v to mg/mL. It has worked tables, five new answers and a title that matches real searches.
- **Pack pages:** price per vial in the title, price start date, corrected returns data, and links to delivery and the calculator.
- **Home page:** product photo loads first, the sideways scroll on phones is gone, the title puts "Next Day" earlier, and there is a new link to the calculator.
- **Info pages:** specific headings; delivery prices in the delivery description; two new FAQ answers (sizes sold, online only).
- **Technical:** /favicon.ico works, /shipping goes to /delivery, and the home page has a sitemap date.
- **Tools:** `npm run seo:audit`, `npm run test:dilution`, and `npm run indexnow` (used after the deploy: Bing's service accepted the 14 changed pages).

## Speed: before and after

Lighthouse on a simulated phone, middle of three runs. Both builds used the same settings.

| Page | Score before | Score after | Largest paint before | Largest paint after |
|---|---|---|---|---|
| Home | 93 | 95 | 3.16s | 2.73s |
| 10-vial pack | 96 | 96 | 2.73s | 2.71s |
| Calculator | 94 | 97 | 2.98s | 2.44s |
| Products | 94 | 97 | 3.05s | 2.57s |
| FAQ | 91 | 93 | 3.49s | 3.19s |

Only the home page gain has a clear cause, the photo change. The others are within normal variation between runs: an earlier baseline scored the calculator 98 and products 97. Layout shift is 0.003 before and after. A Lighthouse score is not a ranking.

**CSS test:** turning off inline CSS cut the home page HTML from 65 KB to 30 KB compressed, but first paint slowed from 0.95s to 1.21s on every page, with no consistent gain elsewhere. The setting stays on.

## Checks

| Check | Result |
|---|---|
| Production build and type check | Pass |
| SEO audit, 22 pages | 0 errors, 1 warning (home title is 71 characters; the part cut off is the brand name) |
| Same audit on the old version | 29 errors, so it does catch these problems |
| Nine test and content scripts, including feed, pricing, sale and upsell | Pass |
| Layout of ten pages at 320, 390, 768 and 1280px | No page errors. Only the home page overflowed; it no longer scrolls sideways at 390px in the final build |
| Checkout from the home and 10-vial pages | Sends the correct order; stopped before payment |
| Live site after the deploy | No sideways scroll on the five pages checked at 390px. Checkout sends the correct order (stopped before payment). New titles, redirects, price dates and returns data are being served. The audit reports 0 errors. The FAQ page error stopped once the Cloudflare email setting was turned off: 12 of 12 loads failed before, 0 of 12 after |
| Lint | Not run: the project has no lint setup |

## Second review

Reading the work again as an outside consultant led to these:

- The sideways scroll, which the first audit missed because it only read HTML. Fixed.
- The first speed baseline used different delivery settings. It was rebuilt so the comparison is fair.
- "Cheapest price in the UK" and "30% off" need evidence. Owner decision, see SEO-OPPORTUNITIES.md.
- The largest remaining gains are Merchant Center, proof of quality, and links from other sites. More code will not replace them.
