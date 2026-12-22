import type { Metadata, Viewport } from "next";
import { brand } from "@/config/brand";
import { BUNDLES, PRODUCT, formatMinor, nextDayOffered, perVialMinor } from "@/config/funnel";
import { canonicalOrigin } from "@/lib/site-url";
import { returnPolicySchema } from "@/lib/product-schema";
import { brandCssVariables } from "@/lib/theme";
import { bodyFont, displayFont } from "@/app/fonts";
import { Analytics } from "@/components/Analytics";
import { CookieBanner } from "@/components/consent/CookieBanner";
import { JsonLd } from "@/components/JsonLd";
import { googleTagHeadScript } from "@/lib/google-ads";
import "../globals.css";

const SITE = canonicalOrigin();

const PRICE = formatMinor(PRODUCT.unitPriceMinor);
/** Cheapest per-vial price across all tiers. Derived, so re-pricing a bundle
 *  in config can never leave the meta description quoting a stale figure. */
const LOWEST_PER_VIAL = formatMinor(Math.min(...BUNDLES.map(perVialMinor)));

// Authored for click-through, not assembled from config prose — the previous
// value concatenated PRODUCT.composition + PRODUCT.use and ran to 297
// characters, so Google truncated it mid-sentence. Keep this under ~155.
//
// Every claim is still verbatim from config/funnel.ts or derived from it, and
// there is no therapeutic language: the product is described only as a diluent
// for laboratory/research use. Delivery claims must come from config (as
// NEXT_DAY below does), never typed here.
// Next day is named only while checkout can sell it (nextDayOffered), the
// same switch the delivery page and the buy box read. "bac water next day
// delivery" ranks ~4 with no title or description mentioning it (Search
// Console, Sept–Dec 2026).
const NEXT_DAY = nextDayOffered();
const DESCRIPTION = `BAC water (bacteriostatic water) in a sealed ${PRODUCT.size}, ${PRICE} — down to ${LOWEST_PER_VIAL} a vial in bulk. UK stock${
  NEXT_DAY ? ", next day delivery" : ""
}, for laboratory and research use.`;

// "BAC water UK" leads because it is how most buyers type the query (the
// #1 result for both "bac water uk" and "bacteriostatic water uk" leads with
// it, Dec 2026); the full name follows for the long form. The price is ours
// alone, and is the CTR hook.
//
// "Next Day" sits beside the lead rather than at the end: with the brand
// suffix the title runs to 71 characters, and Google cuts a title from the
// right. In this order the part it drops is " | BacLab", which it prints
// above the result anyway, and not the delivery claim people search for.
const TITLE = `BAC Water UK${NEXT_DAY ? ", Next Day" : ""} | ${PRODUCT.name} ${PRODUCT.size}, ${PRICE}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: `${TITLE} | ${brand.name}`,
    template: `%s | ${brand.name}`,
  },
  description: DESCRIPTION,
  // The site is served from a single canonical origin. Without this, a
  // multi-domain deployment silently competes with itself in search.
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: brand.name,
    title: TITLE,
    description: DESCRIPTION,
    url: SITE,
    locale: "en_GB",
    // og:image comes from app/opengraph-image.tsx via the file convention.
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    // twitter:image likewise comes from app/opengraph-image.tsx.
  },
  robots: { index: true, follow: true },
  // Search Console ownership token. Renders nothing until the env var is
  // set, so an unverified deployment ships no empty tag.
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
};

/**
 * `viewport-fit=cover` is the half of the safe-area contract that lives in
 * the meta tag: without it `env(safe-area-inset-*)` resolves to 0, and the
 * mobile buy bar's `max(0.75rem, env(safe-area-inset-bottom))` silently
 * becomes a plain 0.75rem under the home indicator.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
};

const organizationSchema = {
  "@context": "https://schema.org",
  // OnlineStore, the Organization subtype Google asks online retailers to
  // use: it is what lets the store-wide returns policy below apply to every
  // product, in search and in Merchant Center, not only where a page's own
  // Offer repeats it.
  "@type": "OnlineStore",
  "@id": `${SITE}/#organization`,
  // The trading name is the entity name, because it is what people search
  // ("baclab" is half the site's clicks) and what answer engines should
  // call us; the registered company goes in legalName, its proper property.
  name: brand.name,
  ...(brand.company.legalName ? { legalName: brand.company.legalName } : {}),
  alternateName: Array.from(new Set(brand.alternateNames.filter((n) => n !== brand.name))),
  url: SITE,
  ...(brand.company.foundingDate ? { foundingDate: brand.company.foundingDate } : {}),
  ...(brand.company.postalAddress.streetAddress
    ? {
        address: {
          "@type": "PostalAddress",
          ...brand.company.postalAddress,
        },
      }
    : {}),
  ...(brand.sameAs.length > 0 ? { sameAs: brand.sameAs } : {}),
  ...(brand.contact.phone ? { telephone: brand.contact.phone } : {}),
  logo: `${SITE}/logo.svg`,
  // Omit contactPoint entirely rather than publish a placeholder. The previous
  // build shipped "+971 XX XXX XXXX" into structured data.
  contactPoint:
    brand.contact.email
      ? {
          "@type": "ContactPoint",
          email: brand.contact.email,
          ...(brand.contact.phone ? { telephone: brand.contact.phone } : {}),
          contactType: "customer service",
          areaServed: "GB",
        }
      : undefined,
  ...(brand.company.vatNumber ? { vatID: brand.company.vatNumber } : {}),
  // The registered company, by the number anyone can look up. It ties the
  // trading name to a real entity for a search engine deciding whether to
  // trust a shop it has not seen before.
  ...(brand.company.companyNumber
    ? {
        identifier: {
          "@type": "PropertyValue",
          propertyID: "UK Companies House company number",
          value: brand.company.companyNumber,
        },
      }
    : {}),
  hasMerchantReturnPolicy: returnPolicySchema(),
};

/**
 * The site as an entity: what Google reads for the site name shown above a
 * result, and the node every page's WebPage points at with isPartOf.
 */
const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE}/#website`,
  url: SITE,
  name: brand.name,
  alternateName: Array.from(new Set(brand.alternateNames.filter((n) => n !== brand.name))),
  inLanguage: "en-GB",
  publisher: { "@id": `${SITE}/#organization` },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-GB"
      className={`${bodyFont.variable} ${displayFont.variable}`}
      style={brandCssVariables() as React.CSSProperties}
    >
      <head>
        {/* First thing in <head>. Loads Google only for a visitor who has
            accepted cookies (lib/google-ads.ts). */}
        <script dangerouslySetInnerHTML={{ __html: googleTagHeadScript() }} />
      </head>
      <body className="font-sans">
        <JsonLd data={organizationSchema} />
        <JsonLd data={websiteSchema} />
        {children}
        <Analytics />
        <CookieBanner />
      </body>
    </html>
  );
}
