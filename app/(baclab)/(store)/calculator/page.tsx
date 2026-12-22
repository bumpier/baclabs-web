import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { brand } from "@/config/brand";
import { VIAL_ML } from "@/config/funnel";
import { canonicalOrigin } from "@/lib/site-url";
import { JsonLd } from "@/components/JsonLd";
import { DilutionCalculator } from "@/components/guides/DilutionCalculator";
import { FaqList } from "@/components/guides/FaqList";
import { BuyCard, DataTable } from "@/components/guides/GuideArticle";
import { faqPageSchema, pageBreadcrumbSchema } from "@/lib/guide-seo";
import { FACTS } from "@/content/facts";
import type { GuideFaq } from "@/content/guides/types";
import { contentHref } from "@/lib/blog-migration";
import {
  formatFigure,
  formatMass,
  formatVolume,
  massInVolume,
  percentToMgPerMl,
  stockDilution,
} from "@/lib/dilution";

export const dynamic = "force-static";

// The title and description name the sums the page is found for. Search
// Console (Sept to Dec 2026) shows this page drawing more impressions than
// any other on the site, at an average position near 7, for searches such as
// "10% of 2ml", "0.1% of 10 ml", "1:2 dilution" and "mg/ml to ug/ml dilution
// calculator", and fewer than one searcher in a hundred clicking: the old
// title promised only "mg/ml for bacteriostatic water".
const DESCRIPTION =
  "Free dilution calculator: mg/mL from mass and volume, diluent for a target concentration, C1V1 = C2V2 stock dilutions and % w/v to mg/mL. Worked examples.";

export const metadata: Metadata = pageMetadata({
  title: "Dilution calculator: mg/mL, % w/v and C1V1 = C2V2",
  description: DESCRIPTION,
  path: "/calculator",
});

const FAQ: GuideFaq[] = [
  {
    q: "How is concentration calculated?",
    a: "Concentration equals the mass of substance in the vial divided by the volume of diluent added. 5 mg dissolved in 2 mL gives 2.5 mg/mL, which is 2,500 µg/mL. Each 0.1 mL aliquot of that solution contains 0.25 mg.",
  },
  {
    q: "What units does the calculator use?",
    a: "Milligrams for mass, millilitres for volume, and mg/mL for concentration, with µg shown alongside. 1 mg is 1,000 µg and 1 mL is 1,000 µL.",
  },
  {
    q: "Does adding the diluent change the volume?",
    a: "The calculator assumes the dissolved substance adds no measurable volume, which is a fair approximation for a few milligrams in a millilitre or more. For larger masses the true volume is slightly higher and the true concentration slightly lower.",
  },
  {
    q: "How many times can a 10 mL vial of diluent be used?",
    a: `That depends only on how much is withdrawn each time: a ${VIAL_ML} mL vial gives ten 1 mL draws or five 2 mL draws. Whatever is left must be discarded ${FACTS.openedLimitDays} days after the stopper is first punctured.`,
  },
  {
    q: "What does C1V1 = C2V2 mean?",
    a: "It is the dilution equation. The amount of solute does not change when a solution is diluted, so the starting concentration times the volume taken (C1 × V1) equals the final concentration times the final volume (C2 × V2). To make 10 mL at 1 mg/mL from a 10 mg/mL stock, V1 = 1 × 10 ÷ 10 = 1 mL of stock, made up to 10 mL with 9 mL of diluent.",
  },
  {
    q: "How do I convert a percentage (% w/v) to mg/mL?",
    a: "Multiply by ten. A 1% w/v solution holds 1 g of solute in every 100 mL, which is 10 mg in every mL. So 0.1% w/v is 1 mg/mL, 0.5% w/v is 5 mg/mL and 10% w/v is 100 mg/mL. To go the other way, divide mg/mL by ten.",
  },
  {
    q: "How much solute is in 10 mL of a 0.1% solution?",
    a: "10 mg, if the percentage is weight in volume (w/v). 0.1% w/v is 1 mg/mL, and 1 mg/mL × 10 mL = 10 mg. If the percentage is volume in volume (v/v), 0.1% of 10 mL is 0.01 mL, which is 10 µL.",
  },
  {
    q: "How do I convert mg/mL to µg/mL?",
    a: "Multiply by 1,000, because 1 mg is 1,000 µg. 2.5 mg/mL is 2,500 µg/mL. To convert µg/mL to mg/mL, divide by 1,000.",
  },
  {
    q: "What is a 1:2 dilution?",
    a: "Usually one part of the solution in two parts in total: 2.5 mL of stock made up to 5 mL with 2.5 mL of diluent, which halves the concentration (a dilution factor of 2). Some protocols write 1:2 to mean one part stock to two parts diluent, which is three parts in total and a factor of 3. Check which convention the protocol in front of you uses.",
  },
  {
    q: "Which diluent does this assume?",
    a: `Any. The arithmetic is the same for bacteriostatic water, sterile water or saline. The difference between them is the preservative: bacteriostatic water contains a bacteriostatic preservative, which is what allows one vial to be entered more than once.`,
  },
];

const EXAMPLES = {
  caption: "Worked examples",
  columns: ["Substance in vial", "Diluent added", "Concentration", "Per 0.1 mL aliquot"],
  rows: [
    ["2 mg", "1 mL", "2 mg/mL", "0.2 mg (200 µg)"],
    ["5 mg", "1 mL", "5 mg/mL", "0.5 mg (500 µg)"],
    ["5 mg", "2 mL", "2.5 mg/mL", "0.25 mg (250 µg)"],
    ["10 mg", "2 mL", "5 mg/mL", "0.5 mg (500 µg)"],
    ["10 mg", "5 mL", "2 mg/mL", "0.2 mg (200 µg)"],
    ["50 mg", "5 mL", "10 mg/mL", "1 mg (1,000 µg)"],
  ],
};

// The two tables below are computed by lib/dilution.ts, the same code the
// calculator runs, so a table can never disagree with the tool above it.
const STOCK_ROWS: readonly (readonly [number, number, number])[] = [
  [10, 1, 10],
  [10, 5, 10],
  [50, 5, 10],
  [100, 10, 5],
  [100, 1, 10],
  [1000, 10, 100],
];

const STOCK_EXAMPLES = {
  caption: "C1V1 = C2V2 worked examples",
  columns: ["Stock (C1)", "Target (C2)", "Final volume (V2)", "Stock to take (V1)", "Diluent to add", "Dilution"],
  rows: STOCK_ROWS.map(([c1, c2, v2]) => {
    const d = stockDilution(c1, c2, v2);
    if (!d) throw new Error(`calculator: no dilution for ${c1} -> ${c2}`);
    return [
      `${formatFigure(c1)} mg/mL`,
      `${formatFigure(c2)} mg/mL`,
      formatVolume(v2),
      formatVolume(d.stockVolume),
      formatVolume(d.diluentVolume),
      `1 in ${formatFigure(d.factor, 2)}`,
    ];
  }),
};

const PERCENT_ROWS = [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10];

const PERCENT_EXAMPLES = {
  caption: "Percent weight/volume (% w/v) to mg/mL",
  columns: ["% w/v", "mg/mL", "µg/mL", "In 1 mL", "In 2 mL", "In 5 mL", "In 10 mL"],
  rows: PERCENT_ROWS.map((p) => {
    const c = percentToMgPerMl(p);
    return [
      `${formatFigure(p)}%`,
      formatFigure(c),
      formatFigure(c * 1000, 0),
      ...[1, 2, 5, 10].map((ml) => formatMass(massInVolume(c, ml))),
    ];
  }),
};

export default function CalculatorPage() {
  const site = canonicalOrigin();
  const appSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Dilution and concentration calculator",
    url: `${site}/calculator`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript",
    offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
    isAccessibleForFree: true,
    inLanguage: "en-GB",
    featureList: [
      "Concentration in mg/mL from mass and diluent volume",
      "Volume of diluent to add for a target concentration",
      "Stock solution dilution by C1V1 = C2V2",
      "Percent weight/volume (% w/v) to mg/mL conversion",
    ],
    publisher: { "@type": "Organization", name: brand.company.legalName || brand.name, url: site },
    description: DESCRIPTION,
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
      <JsonLd data={pageBreadcrumbSchema("Dilution calculator", "/calculator")} />
      <JsonLd data={appSchema} />
      <JsonLd data={faqPageSchema(FAQ)} />

      <nav aria-label="Breadcrumb" className="text-sm text-ink-soft">
        <Link href={contentHref("/guides")} className="link">
          Guides
        </Link>
      </nav>
      <h1 className="mt-4 text-3xl sm:text-4xl">Dilution and concentration calculator</h1>
      <p className="measure mt-3 text-base text-ink-soft">
        Four sums in one place. Enter what is in the vial and how much diluent goes in, and read the
        concentration in mg/mL. Set the concentration you want and read the volume to add. Dilute a
        stock solution with C1V1 = C2V2. Or convert a percentage (% w/v) to mg/mL and see how much a
        given volume contains.
      </p>

      <div className="mt-8">
        <DilutionCalculator />
      </div>

      <section className="mt-14" aria-labelledby="examples-heading">
        <h2 id="examples-heading" className="text-2xl">
          Worked examples
        </h2>
        <p className="measure mt-3 text-base text-ink-soft">
          The same arithmetic across common vial contents. Mass divided by volume gives mg/mL;
          multiply by the aliquot volume to see what each withdrawal contains.
        </p>
        <DataTable table={EXAMPLES} />
      </section>

      <section className="mt-14" aria-labelledby="stock-heading">
        <h2 id="stock-heading" className="text-2xl">
          Diluting a stock solution: C1V1 = C2V2
        </h2>
        <p className="measure mt-3 text-base text-ink-soft">
          Diluting a solution does not change how much solute is in it, only the volume it is spread
          through. So the concentration you start with times the volume you take equals the
          concentration you end with times the final volume: C1 × V1 = C2 × V2. Rearranged for the
          volume of stock to take, V1 = C2 × V2 ÷ C1, and the diluent to add is V2 − V1. Both
          concentrations must be in the same unit.
        </p>
        <DataTable table={STOCK_EXAMPLES} />
      </section>

      <section className="mt-14" aria-labelledby="percent-heading">
        <h2 id="percent-heading" className="text-2xl">
          Percent solutions (% w/v) and mg/mL
        </h2>
        <p className="measure mt-3 text-base text-ink-soft">
          A percentage weight in volume is grams of solute per 100 mL of solution. 1% w/v is 1 g in
          100 mL, which is 10 mg in 1 mL, so multiplying a percentage by ten gives mg/mL. The table
          shows the mass of solute in common volumes: 10 mL of a 0.1% w/v solution holds 10 mg.
        </p>
        <DataTable table={PERCENT_EXAMPLES} />
      </section>

      <section className="mt-14" aria-labelledby="units-heading">
        <h2 id="units-heading" className="text-2xl">
          Units
        </h2>
        <ul className="prose-guide mt-4 list-disc pl-5">
          <li>1 mg = 1,000 µg (micrograms). 1 g = 1,000 mg.</li>
          {/* Volumes stay in mL and µL. No syringe "units": that scale is an
              insulin measure, and stating it reads as dosing (Google Ads
              review, 30 Nov 2026). */}
          <li>1 mL = 1 cc = 1,000 µL, so 0.1 mL is 100 µL.</li>
          <li>mg/mL × aliquot volume in mL = mg in the aliquot.</li>
          <li>1 mg/mL = 1,000 µg/mL = 0.1% w/v. 1% w/v = 10 mg/mL.</li>
          <li>
            A {VIAL_ML} mL vial of diluent yields {VIAL_ML} draws of 1 mL, {VIAL_ML * 2} of 0.5 mL, or{" "}
            {VIAL_ML * 10} of 0.1 mL.
          </li>
        </ul>
      </section>

      <section className="mt-14" aria-labelledby="calc-faq-heading">
        <h2 id="calc-faq-heading" className="text-2xl">
          Questions
        </h2>
        <div className="mt-5">
          <FaqList items={FAQ} />
        </div>
      </section>

      <BuyCard />

      <p className="mt-10 text-xs text-ink-soft">
        This tool does arithmetic. It does not recommend any quantity, concentration or use, and it
        is not a substitute for a laboratory protocol. See the{" "}
        <Link href="/disclaimer" className="link">
          product disclaimer
        </Link>
        .
      </p>
    </div>
  );
}
