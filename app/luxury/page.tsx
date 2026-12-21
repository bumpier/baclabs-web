import Link from "next/link";
import { ViewContentTracker } from "@/components/commerce/ViewContentTracker";
import { Seal } from "@/brands/luxury/components/Marks";
import { artDirected, photoProps } from "@/brands/luxury/components/photo";
import { CHAPTERS, CONCIERGE_BAND, HERO, PRODUCT } from "@/brands/luxury/copy/home";
import { CHAPTER_ARRIVAL, CHAPTER_BOX, CHAPTER_HANDS, GALLERY, HERO_TALL, HERO_WIDE } from "@/brands/luxury/copy/images";
import { serviceFacts } from "@/brands/luxury/service";
import { WEEKEND_DISPATCH_NOTE } from "@/lib/delivery-date";
import { Gallery } from "./Gallery";
import { Purchase } from "./Purchase";
import { XmasBand } from "./XmasBand";
import { formatGbp } from "@/lib/commerce/view";
import { brand, christmasSale, STOREFRONT } from "./site";

/**
 * The brand's one page of commerce, set like a maison's product page.
 *
 *  1. The hero: a photograph the width of the screen, and one line over it.
 *  2. The product (#buy, where an unfinished payment returns): a column of
 *     tall photographs beside a sticky purchase column. On a phone the
 *     photographs become a strip to swipe, above the column.
 *  3. Three chapters (#vial), photograph and short text in turn, the width
 *     of the page: the vial, the packing (and the gift note), the arrival.
 *  4. The concierge, then the footer.
 *
 * Delivery is the catalogue's, through brands/luxury/service.ts. Left out
 * on purpose: promotions, codes, popups, plans and any countdown.
 */
export default function Home() {
  const facts = serviceFacts(STOREFRONT);
  const xmas = christmasSale();
  const hero = artDirected(HERO_WIDE, HERO_TALL, "100vw");
  const gallery = GALLERY.map((p) => photoProps(p, { sizes: "(min-width: 960px) 52vw, 86vw" }));
  const half = "(min-width: 960px) 60vw, 100vw";

  return (
    <main id="main">
      <ViewContentTracker sku={STOREFRONT.packs.find((p) => p.available)?.sku} />
      <section aria-labelledby="hero-heading" className={xmas ? "lv-hero lv-hero--xmas lv-snowfall" : "lv-hero"}>
        <picture>
          <source media={hero.media} srcSet={hero.srcSet} sizes="100vw" />
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- next/image's attributes, alt included (components/photo.ts) */}
          <img {...hero.img} className="lv-hero__img" />
        </picture>
        <div className="lv-hero__copy">
          {xmas ? <p className="lv-hero__eyebrow">{HERO.xmas.eyebrow}</p> : null}
          <h1 id="hero-heading" className="lv-hero__heading">
            {HERO.heading}
          </h1>
          {xmas ? (
            <p className="lv-hero__xmas">{HERO.xmas.line(formatGbp(xmas.upToMinor).replace(".00", ""), xmas.upToPercent, xmas.lastDay)}</p>
          ) : null}
          <a href="#buy" className={xmas ? "lv-hero__action lv-hero__action--xmas" : "lv-hero__action"}>
            {xmas ? HERO.xmas.action : HERO.action}
          </a>
        </div>
      </section>

      <XmasBand />

      <section id="buy" aria-labelledby="product-name" className={xmas ? "lv-product lv-product--xmas" : "lv-product"}>
        <Gallery photos={gallery} />
        <div className="lv-product__column">
          <Purchase brandName={brand.name}>
            {facts ? (
              <ul className="lv-service" aria-label={PRODUCT.service.label}>
                <li>{PRODUCT.service.delivery(facts)}</li>
                <li>{PRODUCT.service.carrier(facts)}</li>
                <li>{WEEKEND_DISPATCH_NOTE}</li>
                <li>
                  {PRODUCT.service.returns}{" "}
                  <Link href="/returns" className="lv-link">
                    {PRODUCT.service.returnsLink}
                  </Link>
                </li>
              </ul>
            ) : null}
            <div className="lv-details">
              <details>
                <summary>{PRODUCT.details.vial.title}</summary>
                <p>{PRODUCT.details.vial.body}</p>
              </details>
              <details>
                <summary>{PRODUCT.details.box.title}</summary>
                <p>{PRODUCT.details.box.body}</p>
              </details>
            </div>
          </Purchase>
        </div>
      </section>

      <div id="vial" className="lv-chapters">
        <section aria-labelledby="chapter-vial" className="lv-chapter lv-chapter--left">
          <figure className="lv-chapter__photo">
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- next/image's attributes, alt included */}
            <img {...photoProps(CHAPTER_BOX, { sizes: half })} className="lv-reveal" />
          </figure>
          <div className="lv-chapter__text">
            <h2 id="chapter-vial" className="lv-chapter__title">
              {CHAPTERS.vial.title}
            </h2>
            <p>{CHAPTERS.vial.body}</p>
          </div>
        </section>

        <section aria-labelledby="chapter-hands" className="lv-chapter lv-chapter--right lv-chapter--claret">
          <div className="lv-chapter__text">
            <h2 id="chapter-hands" className="lv-chapter__title">
              {CHAPTERS.hands.title}
            </h2>
            <p>{CHAPTERS.hands.body(STOREFRONT.flags.giftNote)}</p>
          </div>
          <figure className="lv-chapter__photo">
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- next/image's attributes, alt included */}
            <img {...photoProps(CHAPTER_HANDS, { sizes: half })} className="lv-reveal" />
          </figure>
        </section>

        {facts ? (
          <section aria-labelledby="chapter-arrival" className="lv-chapter lv-chapter--full">
            <figure className="lv-chapter__photo">
              {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- next/image's attributes, alt included */}
              <img {...photoProps(CHAPTER_ARRIVAL, { sizes: "100vw" })} className="lv-reveal" />
            </figure>
            <div className="lv-chapter__text">
              <h2 id="chapter-arrival" className="lv-chapter__title">
                {CHAPTERS.arrival.title}
              </h2>
              <p>{CHAPTERS.arrival.body(facts)}</p>
              <p className="lv-chapter__aside">{CHAPTERS.arrival.days}</p>
            </div>
          </section>
        ) : null}
      </div>

      <section aria-labelledby="concierge-heading" className="lv-concierge">
        <Seal className="lv-concierge__seal" />
        <h2 id="concierge-heading" className="lv-concierge__title">
          {CONCIERGE_BAND.title}
        </h2>
        <p className="lv-concierge__body">{CONCIERGE_BAND.body}</p>
        <Link href="/contact" className="lv-button lv-button--bone">
          {CONCIERGE_BAND.action}
        </Link>
      </section>
    </main>
  );
}
