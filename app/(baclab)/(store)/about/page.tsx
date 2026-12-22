import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { BUNDLES, PRODUCT, formatMinorShort, perVialMinor } from "@/config/funnel";
import { JsonLd } from "@/components/JsonLd";
import { BuyCard } from "@/components/guides/GuideArticle";
import { deliveryCostSentence, sameDayDispatchSentence } from "@/lib/buying-answers";
import { pageBreadcrumbSchema } from "@/lib/guide-seo";
import { supportEmail } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { canonicalOrigin } from "@/lib/site-url";

export const dynamic = "force-static";

export const metadata: Metadata = pageMetadata({
  title: `About ${brand.name} — UK BAC water supplier`,
  description: `Who ${brand.name} is: a UK online shop selling one product, BAC water (bacteriostatic water) in sealed ${PRODUCT.size}s, from UK stock. Company details, how orders are handled and how to reach us.`,
  path: "/about",
});

/**
 * Who sells this (22 Dec 2026).
 *
 * The shops that outrank this one each say who they are on a page of their
 * own; here the company's name and number were only in the footer and the
 * terms. A search engine weighing a shop it has never heard of, and an AI
 * assistant asked "is BacLab legit", both look for this page.
 *
 * ONLY CONFIRMED FACTS. Everything is read from config, and a fact config
 * does not hold renders nothing: there is no registered address, phone
 * number, founding date or manufacturer here until the operator supplies
 * one (config/brand.ts, config/documentation.ts). No therapeutic framing,
 * no named preservative, no price superlative.
 */
export default function AboutPage() {
  const site = canonicalOrigin();
  const { company, trustpilot } = brand;
  const email = supportEmail();
  const single = BUNDLES.reduce((a, b) => (b.vials < a.vials ? b : a));
  const largest = BUNDLES.reduce((a, b) => (b.vials > a.vials ? b : a));
  const lowest = Math.min(...BUNDLES.map(perVialMinor));
  const dispatch = sameDayDispatchSentence();
  const tradesAs = Boolean(company.legalName) && company.legalName !== brand.name;

  const aboutSchema = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${site}/about#webpage`,
    url: `${site}/about`,
    name: `About ${brand.name}`,
    inLanguage: "en-GB",
    isPartOf: { "@id": `${site}/#website` },
    about: { "@id": `${site}/#organization` },
    mainEntity: { "@id": `${site}/#organization` },
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
      <JsonLd data={pageBreadcrumbSchema("About", "/about")} />
      <JsonLd data={aboutSchema} />

      <h1 className="text-3xl sm:text-4xl">About {brand.name}</h1>
      <p className="measure mt-4 text-lg text-ink-soft">
        {brand.name} is a UK online shop that sells one product: BAC water (bacteriostatic water) in sealed{" "}
        {PRODUCT.size}s, held in UK stock and delivered to UK addresses. It is sold as a laboratory and research
        diluent.
      </p>

      <div className="mt-12 space-y-12">
        <section aria-labelledby="who-heading">
          <h2 id="who-heading" className="text-2xl">
            Who runs {brand.name}
          </h2>
          <div className="measure mt-4 space-y-4 text-base text-ink-soft">
            {tradesAs ? (
              <p>
                {brand.name} is a trading name of {company.legalName}
                {company.companyNumber
                  ? `, a company registered in England and Wales under number ${company.companyNumber}`
                  : ""}
                . When you order, your contract is with {company.legalName}, on the{" "}
                <Link href="/terms" className="link">
                  terms and conditions
                </Link>{" "}
                published on this site.
              </p>
            ) : null}
            <p>
              We are an online shop only. There is no counter or collection point, and every order is sent by
              tracked delivery.
            </p>
          </div>
        </section>

        <section aria-labelledby="sell-heading">
          <h2 id="sell-heading" className="text-2xl">
            What we sell
          </h2>
          <div className="measure mt-4 space-y-4 text-base text-ink-soft">
            <p>
              One product in {BUNDLES.length} pack sizes. {PRODUCT.composition} A single vial is{" "}
              <span className="tabular">{formatMinorShort(single.priceMinor)}</span>, and packs run up to{" "}
              {largest.vials} vials at <span className="tabular">{formatMinorShort(lowest)}</span> a vial. Every
              price is on the{" "}
              <Link href="/products" className="link">
                BAC water prices page
              </Link>
              , and it is the same for every customer.
            </p>
            <p>
              We do not stock peptides, research compounds, syringes or other laboratory consumables.
              Bacteriostatic water is sold here as a
              laboratory reagent, not as a medicine or a medical device, and we make no therapeutic claim for
              it. The{" "}
              <Link href="/disclaimer" className="link">
                product disclaimer
              </Link>{" "}
              sets that out in full.
            </p>
          </div>
        </section>

        <section aria-labelledby="orders-heading">
          <h2 id="orders-heading" className="text-2xl">
            How orders are handled
          </h2>
          <div className="measure mt-4 space-y-4 text-base text-ink-soft">
            <p>
              Stock is held in the {PRODUCT.origin} and orders are packed and sent from here.
              {dispatch ? ` ${dispatch}` : ""} {deliveryCostSentence()} The{" "}
              <Link href="/delivery" className="link">
                delivery page
              </Link>{" "}
              has the full detail, and every order can be followed on the{" "}
              <Link href="/track" className="link">
                order tracking page
              </Link>
              .
            </p>
            <p>
              Payment is taken by Stripe on Stripe&rsquo;s own checkout page. Card details are never sent to,
              or stored by, this site. Unopened vials can be returned under the{" "}
              <Link href="/returns" className="link">
                returns policy
              </Link>
              .
            </p>
          </div>
        </section>

        <section aria-labelledby="proof-heading">
          <h2 id="proof-heading" className="text-2xl">
            Reviews and documentation
          </h2>
          <div className="measure mt-4 space-y-4 text-base text-ink-soft">
            <p>
              Customer reviews are collected independently on{" "}
              <a href={trustpilot.profileUrl} className="link" rel="noopener">
                Trustpilot
              </a>
              , where anyone who has bought from us can leave one. We cannot edit what is published there.
            </p>
            <p>
              The specification, the safety data sheet and an explanation of what a certificate of analysis
              records are on the{" "}
              <Link href="/quality-and-documentation" className="link">
                quality and documentation page
              </Link>{" "}
              and the{" "}
              <Link href="/safety-data-sheet" className="link">
                safety data sheet
              </Link>
              .
            </p>
          </div>
        </section>

        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading" className="text-2xl">
            How to reach us
          </h2>
          <p className="measure mt-4 text-base text-ink-soft">
            {email ? (
              <>
                Email{" "}
                <a href={`mailto:${email}`} className="link">
                  {email}
                </a>{" "}
                or use the{" "}
              </>
            ) : (
              <>Use the </>
            )}
            <Link href="/contact" className="link">
              contact form
            </Link>
            . Questions about the product, an order or a trade quantity all come to the same place, and the{" "}
            <Link href="/faq" className="link">
              BAC water FAQ
            </Link>{" "}
            answers the ones we are asked most.
          </p>
        </section>
      </div>

      <BuyCard />
    </div>
  );
}
