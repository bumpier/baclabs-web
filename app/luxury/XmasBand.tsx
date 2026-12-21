import { XMAS } from "@/brands/luxury/copy/home";
import { formatGbp } from "@/lib/commerce/view";
import { storefrontView } from "@/lib/commerce/storefront";
import { brand, offerLastDay } from "./site";
import { XmasCountdown } from "./XmasCountdown";

const whole = (minor: number) => formatGbp(minor).replace(".00", "");

/**
 * The Christmas Sale, the width of the page, straight after the hero: a deep
 * red ground with snow falling and gold type, each reduced bundle as a gift
 * tag (was, now, what it saves), and the time left. Read when the page
 * renders, like the prices, so the whole band goes when the offer ends.
 */
export function XmasBand() {
  const packs = storefrontView(brand).packs.filter((p) => p.available && p.wasMinor !== null && p.offer);
  if (packs.length === 0) return null;
  const endsAt = packs[0]!.offer!.endsAt;
  const lastDay = offerLastDay(endsAt);
  const best = Math.max(...packs.map((p) => Math.floor(((p.wasMinor! - p.priceMinor) / p.wasMinor!) * 100)));

  return (
    <section aria-labelledby="xmas-heading" className="lv-xmas lv-snowfall">
      <div className="lv-xmas__inner">
        <p className="lv-xmas__eyebrow">
          <span aria-hidden="true">❄</span> {XMAS.eyebrow(lastDay)} <span aria-hidden="true">❄</span>
        </p>
        <h2 id="xmas-heading" className="lv-xmas__title">
          {XMAS.title}
        </h2>
        <p className="lv-xmas__lede">{XMAS.lede(best)}</p>

        <ul className="lv-xmas__tags">
          {packs.map((p) => {
            const percent = Math.floor(((p.wasMinor! - p.priceMinor) / p.wasMinor!) * 100);
            return (
              <li key={p.sku} className="lv-tag">
                <span className="lv-tag__ribbon" aria-hidden="true" />
                <span className="lv-tag__percent">−{percent}%</span>
                <span className="lv-tag__name">{XMAS.vials(p.vials)}</span>
                <span className="lv-tag__prices">
                  <s>
                    <span className="sr-only">{XMAS.was} </span>
                    {formatGbp(p.wasMinor!)}
                  </s>{" "}
                  <strong>{formatGbp(p.priceMinor)}</strong>
                </span>
                <span className="lv-tag__save">{XMAS.save(whole(p.wasMinor! - p.priceMinor))}</span>
                <a href={`/?buy=${p.sku}:1#buy`} className="lv-tag__action">
                  {XMAS.choose}
                  <span className="sr-only"> {XMAS.vials(p.vials)}</span>
                </a>
              </li>
            );
          })}
        </ul>

        <XmasCountdown endsAt={endsAt} label={XMAS.countdown} />
        <p className="lv-xmas__note">{XMAS.note}</p>
      </div>
    </section>
  );
}
