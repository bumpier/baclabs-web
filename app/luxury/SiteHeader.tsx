import Link from "next/link";
import { Wordmark } from "@/brands/luxury/components/Marks";
import { ANNOUNCE, NAV, SALE_ANNOUNCE } from "@/brands/luxury/copy/site";
import { formatGbp } from "@/lib/commerce/view";
import { serviceFacts } from "@/brands/luxury/service";
import { BagButton } from "./Bag";
import { brand, christmasSale, STOREFRONT } from "./site";

/**
 * Every page's top: one line of the delivery every order gets (from the
 * catalogue, through brands/luxury/service.ts), then the header, which stays
 * at the top as the page scrolls. The wordmark sits in the centre; a few
 * words either side; the bag on the right opens the drawer (app/luxury/
 * Bag.tsx). A server component: only the bag button runs in the browser.
 */
export function SiteHeader() {
  const facts = serviceFacts(STOREFRONT);
  const xmas = christmasSale();
  return (
    <>
      <a href="#main" className="lv-skip">
        {NAV.skip}
      </a>
      {xmas ? (
        <Link href="/#buy" className="lv-announce lv-announce--xmas">
          <span className="lv-snow" aria-hidden="true">✦</span>
          <span>{SALE_ANNOUNCE(formatGbp(xmas.upToMinor).replace(".00", ""), xmas.lastDay)}</span>
          <span className="lv-snow" aria-hidden="true">✦</span>
        </Link>
      ) : facts ? (
        <div className="lv-announce">
          <p>{ANNOUNCE(facts)}</p>
        </div>
      ) : null}
      <header className="lv-header">
        <nav aria-label={NAV.label} className="lv-header__inner">
          <ul className="lv-header__links">
            <li>
              <Link href="/#buy">{NAV.shop}</Link>
            </li>
            <li className="lv-wide-only">
              <Link href="/#vial">{NAV.vial}</Link>
            </li>
          </ul>
          <Link href="/" className="lv-header__mark" aria-label={NAV.home(brand.name)}>
            <Wordmark className="lv-header__wordmark" />
          </Link>
          <ul className="lv-header__links lv-header__links--end">
            <li className="lv-wide-only">
              <Link href="/contact">{NAV.concierge}</Link>
            </li>
            <li>
              <BagButton />
            </li>
          </ul>
        </nav>
      </header>
    </>
  );
}
