import Link from "next/link";
import { brand } from "@/config/brand";
import { PRODUCT } from "@/config/funnel";
import { FACTS } from "@/content/facts";
import { contentHref } from "@/lib/blog-migration";
import { BUYING_FIGURES, deliveryCostSentence, sameDayDispatchSentence } from "@/lib/buying-answers";

/**
 * "What is bacteriostatic water?", below the buy section and the pack grid
 * rather than above or beside the buy box. The buy section is the photo,
 * the specification and the buy box, nothing else.
 *
 * The definition is the passage an answer engine lifts: definition,
 * mechanism, the "not a steriliser" caveat and the laboratory-only use, in
 * that order. Every figure is read from content/facts.ts. The heading is a
 * question because that is the query it answers, and it leads with "BAC
 * water" because that is the name buyers search by (Search Console, 2026).
 *
 * A column, not a section: the home page sets it beside WhereToBuy in
 * AboutBand below.
 */
export function AboutProduct() {
  return (
    <div id="what-is" className="min-w-0 scroll-mt-24">
      <h2 id="what-heading" className="text-2xl">
        What is BAC water (bacteriostatic water)?
      </h2>
      <p className="mt-4 text-base text-ink-soft" data-explainer>
        BAC water is the short name for bacteriostatic water: sterile, purified water to which a
        bacteriostatic preservative has been added. It is supplied in a sealed multi-dose vial with a rubber stopper and a crimped collar. The
        preservative inhibits the growth of bacteria that may enter the vial once the stopper has been
        punctured, which is why the same vial can be entered more than once, for up to {FACTS.openedLimit}.
        Plain sterile water contains no preservative and is single-use once opened; that one ingredient is
        the whole difference between the two. The preservative is bacteriostatic, not bactericidal: it
        slows bacterial growth but does not sterilise the contents and cannot make a contaminated vial
        safe. It is used as a diluent and solvent to dissolve or dilute substances in laboratory and
        research work, and has no activity of its own. It is not a medicine.
      </p>
      <p className="mt-4 text-sm text-ink-soft">
        <Link href={contentHref("/guides/what-is-bacteriostatic-water")} className="link">
          Read the full guide
        </Link>
        {" · "}
        <Link href={contentHref("/guides/bacteriostatic-water-vs-sterile-water")} className="link">
          How it compares with sterile water and saline
        </Link>
        {" · "}
        <Link href="/calculator" className="link">
          Dilution and concentration calculator
        </Link>
      </p>
    </div>
  );
}

/**
 * "Where to buy BAC water in the UK", straight under the buy section.
 *
 * The answer a search engine or an AI assistant can lift whole: who sells it,
 * in what size, from where, at what price, how fast. Every page that outranks
 * this one for "bac water uk" states these on the page in sentences (Google
 * UK, 22 Dec 2026); here they were spread across the buy box, a badge row
 * and the FAQ. Figures come from config through lib/buying-answers.ts, and
 * there is no price superlative: this copy is also the FAQ's and reaches
 * structured data.
 *
 * A column, not a section: see AboutBand.
 */
export function WhereToBuy() {
  const dispatch = sameDayDispatchSentence();

  return (
    <div id="where-to-buy" className="min-w-0 scroll-mt-24">
      <h2 id="where-heading" className="text-2xl">
        Where to buy BAC water in the UK
      </h2>
      <p className="mt-4 text-base text-ink-soft">
        {brand.name} sells BAC water (bacteriostatic water) online, in sealed {PRODUCT.size}s held in UK
        stock and delivered to UK addresses. A single vial is{" "}
            <span className="tabular">{BUYING_FIGURES.single}</span>, and the price falls with every larger
        pack, down to <span className="tabular">{BUYING_FIGURES.lowestPerVial}</span> a vial in the{" "}
        {BUYING_FIGURES.largestVials}-pack. {deliveryCostSentence()}
        {dispatch ? ` ${dispatch}` : ""} Payment is by card, Apple Pay or Google Pay on Stripe&rsquo;s
        checkout. BAC water is sold here as a laboratory and research diluent, not as a medicine.
      </p>
      <p className="mt-4 text-sm text-ink-soft">
        <Link href="/products" className="link">
          BAC water prices for every pack size
        </Link>
        {" · "}
        <Link href="/delivery" className="link">
          Delivery times and costs
        </Link>
        {" · "}
        <Link href="/bulk-bacteriostatic-water" className="link">
          Bulk and wholesale BAC water
        </Link>
      </p>
    </div>
  );
}

/**
 * The two passages side by side in one section: where to buy it, and what it
 * is. They were two full sections, each with its heading in a column of its
 * own, and together ran to a screen and a half; the home page was shortened
 * on 22 Dec 2026. Every sentence is still on the page and still under its own
 * h2, because these are the passages search engines and assistants quote.
 */
export function AboutBand({ className = "section" }: { className?: string }) {
  return (
    <section className={className} aria-label="Buying BAC water in the UK">
      {/* 5 and 7 of 12: the definition is the longer passage, so the wider
          column brings the two to about the same height. */}
      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <WhereToBuy />
        </div>
        <div className="min-w-0 lg:col-span-7">
          <AboutProduct />
        </div>
      </div>
    </section>
  );
}
