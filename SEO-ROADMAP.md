# SEO roadmap: baclab.co.uk

## Deploy day, 22 December 2026

Done: deployed, checked on the live site, and Bing told about the 14 changed pages.

Still to do:

1. In Cloudflare, open Security, then Settings, and turn Email Address Obfuscation off. This stops the FAQ page error and the 404 link. It hides very little today, because the address is still readable elsewhere in the page code.
2. In Search Console, request indexing for the home page, /calculator, /about and the pack pages.
3. In Search Console, press "Validate fix" on the two Merchant listing warnings.

After any later deploy, run `npm run seo:audit -- --url https://baclab.co.uk`, then `npm run indexnow` for the pages that changed. Until step 1 is done, the live audit reports one broken link, /cdn-cgi/l/email-protection.

## First 30 days

- Finish Merchant Center using the registered address.
- Decide on the "Cheapest price in the UK" and "30% off" claims.
- Send over the certificate of analysis, batch number and manufacturer name so they can be published.
- Set up Bing Webmaster Tools.
- In Cloudflare, send http://www.baclab.co.uk straight to https://baclab.co.uk.

## 30 to 90 days

- Compare Search Console with the table in SEO-AUDIT.md. Look at the calculator's click rate and at which page Google shows for "bacteriostatic water uk".
- If several pages still compete for that search, point more internal links at the home page and make the bulk page more clearly about wholesale. Do not delete pages.
- Add product photos and start collecting product reviews.
- Add shop links to the most-read blog guides.

## 90 days onward

- Approach labs, suppliers and university resource pages about the calculator and safety data sheet, which are the most linkable pages.
- Add another tool or page only when Search Console shows demand for it.

## Before every release

    npm run build
    npm run seo:audit

The audit fails on broken links, missing or duplicate titles, wrong canonicals, blocked pages, invalid structured data, feed prices that differ from the page, and wording that breaks the content rules. Add `--strict` to fail on warnings too.
