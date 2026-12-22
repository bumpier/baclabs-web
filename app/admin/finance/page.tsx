import Link from "next/link";
import { requireAdminRole } from "@/lib/adminAuth";
import type { Bucket, FinanceTotals } from "@/lib/finance/ledger";
import { firstSaleDay, lastAdSpendDay, loadFinance } from "@/lib/finance/query";
import { adminBrandScope, brandOptions, brandParam, defaultBrandFor, keepBrandParam } from "@/lib/admin/brand-scope";
import { AD_PLATFORMS, adPlatformLabel, adSpendBetween, adSpendTotal, entryShareBetween } from "@/lib/finance/ad-spend";
import { fulfilmentRateOn, productRateOn, rateOn } from "@/lib/finance/rates";
import { ActionForm } from "@/components/admin/ActionForm";
import { deleteAdSpendAction, saveAdSpendAction } from "./ad-spend-actions";
import { PRESETS, previousRange, resolveRange, sinceFirstOrder } from "@/lib/finance/range";
import { daysInRange, shiftDayKey, shopDayKey } from "@/lib/saleTime";
import { ShippingChart, TakingsChart, type FinancePoint } from "@/components/admin/finance/FinanceCharts";
import { MoreDetail } from "@/components/admin/finance/MoreDetail";
import { describeDelivery, FinanceWarningsPanel, gbp, plural, price, shortDay } from "@/components/admin/finance/parts";

export const dynamic = "force-dynamic";

/**
 * /admin/finance, kept to one question: what came in, what it cost, what is
 * left. The three figures at the top, the sum that makes them, a box to type
 * ad spend into, and the prices the sum uses. Everything else (brands,
 * charts, delivery, packs, customers) sits under "More detail".
 */

const PILL = "rounded-full border px-4 py-1.5 transition-colors";
const PILL_OFF = `${PILL} border-line bg-white text-ink-soft hover:border-brand`;
const PILL_ON = `${PILL} border-brand bg-brand-tint text-brand-deep`;
const H2 = "font-display text-lg font-medium text-brand-deep";

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
const signed = (minor: number) => (minor < 0 ? `−${gbp(-minor)}` : gbp(minor));
const profitColour = (minor: number) => (minor < 0 ? "text-red-600" : "text-emerald-700");

/** "▲ 12% on the 30 days before", or nothing when there is nothing to compare with. */
function versus(current: number, previous: number | undefined, days: number): string | undefined {
  if (previous === undefined || previous === 0) return undefined;
  const period = days === 1 ? "the day before" : `the ${days} days before`;
  const change = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (change === 0) return `Level with ${period}`;
  return `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}% on ${period}`;
}

/** One of the three figures at the top. */
function Big({
  label,
  aside,
  value,
  note,
  tone = "text-brand-deep",
}: {
  label: string;
  aside?: string;
  value: string;
  note?: string;
  tone?: string;
}) {
  return (
    <div className="card p-6">
      <p className="text-sm font-semibold text-ink-soft">
        {label} {aside && <span className="font-normal">{aside}</span>}
      </p>
      <p className={`mt-2 font-display text-4xl font-medium ${tone}`}>{value}</p>
      {note && <p className="mt-2 text-sm text-ink-soft">{note}</p>}
    </div>
  );
}

/** One line of the sum: what it is, how it was worked out, and the amount taken off. */
function CostLine({ label, how, minor }: { label: string; how?: React.ReactNode; minor: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt>
        {label} {how && <span className="ml-1 text-xs text-ink-soft">{how}</span>}
      </dt>
      <dd className="tabular-nums text-ink-soft">{minor > 0 ? `−${gbp(minor)}` : gbp(0)}</dd>
    </div>
  );
}

interface ProfitRow {
  key: string;
  label: string;
  href: string;
  totals: FinanceTotals;
  adMinor: number;
}

/**
 * Money in, ads, the other costs and profit, a line for each day or each
 * brand. "Costs" alone means every cost on this page, ads included. On a
 * phone the two cost columns go, so the profit is never off the screen.
 */
function ProfitTable({
  first,
  rows,
  total,
}: {
  first: string;
  rows: ProfitRow[];
  total: Omit<ProfitRow, "key" | "href">;
}) {
  // On a phone the profit has to fit beside the day without scrolling: tight
  // columns, no costs, and no order count on the narrowest.
  const pad = "px-1.5 py-3 first:pl-3 last:pr-3 sm:px-4 sm:first:pl-4 sm:last:pr-4";
  const head = `${pad} text-right font-semibold`;
  const cell = `${pad} text-right tabular-nums`;
  const wide = "hidden sm:table-cell";
  const roomy = "hidden min-[380px]:table-cell";
  const figures = (r: Pick<ProfitRow, "totals" | "adMinor">, quiet = false) => {
    const profit = r.totals.profitMinor - r.adMinor;
    return (
      <>
        <td className={`${cell} ${roomy}`}>{r.totals.orders}</td>
        <td className={cell}>{gbp(r.totals.takenMinor)}</td>
        <td className={`${cell} ${wide}`}>{gbp(r.adMinor)}</td>
        <td className={`${cell} ${wide}`}>{gbp(r.totals.takenMinor - r.totals.profitMinor)}</td>
        <td className={`${cell} font-semibold ${quiet ? "" : profitColour(profit)}`}>{signed(profit)}</td>
      </>
    );
  };
  return (
    <div className="card mt-4 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-xs uppercase text-ink-soft sm:tracking-wider">
            <th className={`${pad} text-left font-semibold`}>{first}</th>
            <th className={`${head} ${roomy}`}>Orders</th>
            <th className={head}>Money in</th>
            <th className={`${head} ${wide}`}>Ads</th>
            <th className={`${head} ${wide}`}>Other costs</th>
            <th className={head}>Profit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const quiet = r.totals.orders === 0 && r.totals.profitMinor === 0 && r.adMinor === 0;
            return (
              <tr key={r.key} className={quiet ? "text-ink-soft" : "hover:bg-brand-tint/40"}>
                <td className={`${pad} whitespace-nowrap`}>
                  <Link href={r.href} className="font-medium text-brand hover:text-brand-deep">
                    {r.label}
                  </Link>
                </td>
                {figures(r, quiet)}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-line font-semibold text-brand-deep">
            <td className={`${pad} text-xs uppercase tracking-wider text-ink-soft`}>{total.label}</td>
            {figures(total)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default async function AdminFinancePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string; brand?: string }>;
}) {
  await requireAdminRole("ADMIN");

  const today = shopDayKey(new Date());
  const sp = await searchParams;
  const brand = await adminBrandScope(sp.brand);
  const keep = keepBrandParam(sp.brand);
  const pinned = brandParam(sp.brand);
  const adBrand = defaultBrandFor(brand);
  const [firstOrder, lastAd] = await Promise.all([firstSaleDay(), lastAdSpendDay(adBrand)]);

  const asked = resolveRange(sp, today);
  const range = sinceFirstOrder(asked, firstOrder);
  // The days before are only worth comparing with when they are all on record.
  const compare = !firstOrder || previousRange(range).from >= firstOrder;
  const f = await loadFinance(range.from, range.to, { compare, brand });
  const t = f.totals;
  const days = daysInRange(f.from, f.to);
  const soFar = f.to === today;
  const showVat = !!f.vatFrom && f.vatFrom <= f.to;
  const brands = brandOptions();
  const brandName = (id: string) => brands.find((b) => b.id === id)?.label ?? id;

  // The sum: money in, less every cost, is profit.
  const ads = f.ads.total;
  const adMinor = adSpendTotal(ads);
  const postageMinor = t.postageMinor + t.cancelledLabelMinor;
  const profitMinor = t.profitMinor - adMinor;
  const costsMinor = t.takenMinor - profitMinor;
  const prevProfitMinor = f.previous ? f.previous.totals.profitMinor - adSpendTotal(f.previous.ads) : undefined;

  // Ads are typed in a day at a time, so the box opens on the next day to fill in.
  const nextAdDay = lastAd && lastAd < today ? shiftDayKey(lastAd, 1) : today;
  const yesterday = shiftDayKey(today, -1);
  const adsDueBy = f.to < yesterday ? f.to : yesterday;
  const adsMissing = t.takenMinor > 0 && (!lastAd || lastAd < adsDueBy);

  // The prices in force today, as set on /admin/finance/costs.
  const vialNow = productRateOn(f.rates, today);
  const packagingNow = rateOn(f.rates, "packaging", "", today);
  const prices = [
    { label: "One vial", minor: vialNow },
    { label: "Packaging, per parcel", minor: packagingNow },
    { label: "Fulfilment, per parcel", minor: fulfilmentRateOn(f.rates, today) },
    ...[...f.serviceNames]
      .map(([code, name]) => ({ label: `Postage, ${name}`, minor: rateOn(f.rates, "postage", code, today) }))
      .filter((s) => s.minor !== null),
  ];

  const adsIn = (b: Bucket) => adSpendTotal(adSpendBetween(f.ads.byDay, b.from, b.to));
  const points: FinancePoint[] = f.buckets.map((b) => ({
    label: b.label,
    goods: b.totals.goodsMinor / 100,
    delivery: b.totals.deliveryMinor / 100,
    profit: (b.totals.profitMinor - adsIn(b)) / 100,
    postage: (b.totals.postageMinor + b.totals.cancelledLabelMinor) / 100,
    fulfilment: b.totals.fulfilmentMinor / 100,
  }));
  const exportHref = (level: "period" | "order") =>
    keep(`/admin/finance/export?from=${f.from}&to=${f.to}&level=${level}`);
  const bucketHref = (b: Bucket) =>
    keep(f.granularity === "day" ? `/admin/takings?date=${b.key}` : `/admin/finance?from=${b.from}&to=${b.to}`);
  const periodWord = f.granularity === "day" ? "Day" : f.granularity === "week" ? "Week" : "Month";

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="eyebrow">Sales</p>
      <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-brand-deep">Finance</h1>

      {/* Which days */}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2 text-sm font-medium">
          {PRESETS.map((preset) => (
            <Link
              key={preset.id}
              href={keep(`/admin/finance?range=${preset.id}`)}
              className={asked.preset === preset.id ? PILL_ON : PILL_OFF}
              aria-current={asked.preset === preset.id ? "page" : undefined}
            >
              {preset.label}
            </Link>
          ))}
        </div>
        <form method="get" className="flex flex-wrap items-end gap-2">
          {pinned && <input type="hidden" name="brand" value={pinned} />}
          <div>
            <label htmlFor="from" className="label">
              From
            </label>
            {/* Keyed so the fields follow the range when a preset changes it. */}
            <input
              key={`from-${f.from}`}
              id="from"
              name="from"
              type="date"
              defaultValue={f.from}
              min={firstOrder ?? undefined}
              max={today}
              required
              className="field"
            />
          </div>
          <div>
            <label htmlFor="to" className="label">
              To
            </label>
            <input
              key={`to-${f.to}`}
              id="to"
              name="to"
              type="date"
              defaultValue={f.to}
              min={firstOrder ?? undefined}
              max={today}
              required
              className="field"
            />
          </div>
          <button type="submit" className="btn-secondary">
            View
          </button>
        </form>
      </div>

      <h2 className="mt-8 font-display text-xl font-medium text-brand-deep">
        {days === 1 ? shortDay(f.from) : `${shortDay(f.from)} to ${shortDay(f.to)}`}{" "}
        {soFar && <span className="ml-1 font-sans text-sm text-ink-soft">so far</span>}
      </h2>
      {range.cut && (
        <p className="mt-1 max-w-3xl text-sm text-ink-soft">
          Orders are only on record from {shortDay(f.from)}, so this starts there. Ads from before that day are left out
          too: there are no sales to set them against.
        </p>
      )}

      {/* The answer */}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Big
          label="Money in"
          value={gbp(t.takenMinor)}
          note={
            t.orders > 0 ? `${plural(t.orders, "order")}, ${gbp(t.averageMinor)} each on average` : "No orders on these days"
          }
        />
        <Big
          label="Costs"
          value={gbp(costsMinor)}
          note={t.takenMinor > 0 ? `${pct(costsMinor, t.takenMinor)} of the money in` : undefined}
        />
        <Big
          label={profitMinor < 0 ? "Loss" : "Profit"}
          aside="before card fees"
          value={signed(profitMinor)}
          tone={profitColour(profitMinor)}
          note={[
            t.orders > 0 ? `${signed(Math.round(profitMinor / t.orders))} an order` : "",
            versus(profitMinor, prevProfitMinor, days) ?? "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      </div>

      {adsMissing && (
        <p className="alert-note mt-4">
          {!lastAd || lastAd < f.from
            ? "No ad spend is typed in for these days, so the profit has no ads taken off."
            : `Ad spend is only typed in up to ${shortDay(lastAd)}, so the days after that have no ads taken off.`}{" "}
          <a href="#ads" className="link">
            Add ad spend
          </a>
        </p>
      )}

      <FinanceWarningsPanel warnings={f.warnings} serviceNames={f.serviceNames} />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-5">
        {/* The sum */}
        <section className="card p-6 lg:col-span-3">
          <h2 className={H2}>How the profit is worked out</h2>
          <dl className="mt-3 divide-y divide-line text-sm">
            <div className="flex items-baseline justify-between gap-4 py-2.5 font-semibold text-brand-deep">
              <dt>
                Money in{" "}
                <span className="ml-1 text-xs font-normal text-ink-soft">
                  what customers paid, {gbp(t.deliveryMinor)} of it for delivery
                </span>
              </dt>
              <dd className="tabular-nums">{gbp(t.takenMinor)}</dd>
            </div>
            <CostLine
              label="Vials"
              how={`${plural(t.vials, "vial")}${t.productMinor === t.vials * vialNow ? ` × ${price(vialNow)}` : ""}`}
              minor={t.productMinor}
            />
            <CostLine
              label="Packaging"
              how={
                packagingNow === null && t.packagingMinor === 0 ? (
                  <Link href="/admin/finance/costs#packaging" className="link">
                    no price set yet
                  </Link>
                ) : (
                  plural(t.packages, "parcel")
                )
              }
              minor={t.packagingMinor}
            />
            <CostLine label="Fulfilment" how={`packing ${plural(t.packages, "parcel")}`} minor={t.fulfilmentMinor} />
            <CostLine label="Postage" how="the labels bought" minor={postageMinor} />
            {showVat && <CostLine label="VAT" how="inside the money in" minor={t.vatMinor} />}
            {AD_PLATFORMS.map((pl) => (
              <CostLine key={pl.id} label={pl.label} minor={ads[pl.id]} />
            ))}
            <div className="flex items-baseline justify-between gap-4 pt-3 font-display text-xl font-medium">
              <dt className="text-brand-deep">{profitMinor < 0 ? "Loss" : "Profit"}</dt>
              <dd className={profitColour(profitMinor)}>{signed(profitMinor)}</dd>
            </div>
          </dl>
          <ul className="mt-4 space-y-1 text-xs text-ink-soft">
            {adMinor > 0 && t.takenMinor > 0 && (
              <li>You took {gbp(Math.round((t.takenMinor * 100) / adMinor))} for every £1 spent on ads.</li>
            )}
            {t.welcomeVials + t.giftVials > 0 && (
              <li>
                Vials include {plural(t.welcomeVials + t.giftVials, "free vial")} sent with orders: they cost you the
                same.
              </li>
            )}
            {t.cancelledOrders > 0 && (
              <li>
                {plural(t.cancelledOrders, "cancelled order")} ({gbp(t.cancelledMinor)}) left out
                {t.cancelledLabelMinor > 0 ? `; ${gbp(t.cancelledLabelMinor)} of postage on them is still counted` : ""}.
              </li>
            )}
            <li>Card fees (Stripe, PayPal) are not taken off, because the shop does not record them.</li>
          </ul>
        </section>

        {/* Ad spend */}
        <section id="ads" className="card scroll-mt-6 p-6 lg:col-span-2">
          <h2 className={H2}>Add ad spend</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Type what Meta and Google say you spent that day, then save.{" "}
            {lastAd
              ? `Last day filled in for ${brandName(adBrand)}: ${shortDay(lastAd)}.`
              : `Nothing typed in for ${brandName(adBrand)} yet.`}
          </p>
          <ActionForm action={saveAdSpendAction} submitLabel="Save ad spend" className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ad-from" className="label">
                  Day
                </label>
                {/* Keyed so saving a day moves the box on to the next one. */}
                <input
                  key={nextAdDay}
                  id="ad-from"
                  name="fromDay"
                  type="date"
                  defaultValue={nextAdDay}
                  min={firstOrder ?? undefined}
                  max={today}
                  required
                  className="field w-full"
                />
              </div>
              <div>
                <label htmlFor="ad-to" className="label">
                  Until (optional)
                </label>
                <input
                  id="ad-to"
                  name="toDay"
                  type="date"
                  min={firstOrder ?? undefined}
                  max={today}
                  className="field w-full"
                />
              </div>
              {AD_PLATFORMS.map((pl) => (
                <div key={pl.id}>
                  <label htmlFor={`ad-${pl.id}`} className="label">
                    {pl.label} (£)
                  </label>
                  <input id={`ad-${pl.id}`} name={pl.id} inputMode="decimal" placeholder="0.00" className="field w-full" />
                </div>
              ))}
            </div>
            {brands.length > 1 ? (
              <div>
                <label htmlFor="ad-brand" className="label">
                  Brand the ads were for
                </label>
                <select id="ad-brand" name="brand" defaultValue={adBrand} className="field w-full">
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <input type="hidden" name="brand" value={adBrand} />
            )}
          </ActionForm>
          <p className="mt-3 text-xs text-ink-soft">
            Spent nothing? Type 0. Made a mistake? Save the same day again and it replaces the figure. To enter a week or
            a month at once, fill in Until and it is shared out evenly over the days.
          </p>
          {f.ads.entries.length > 0 && (
            <details className="mt-4 border-t border-line pt-3 text-sm">
              <summary className="cursor-pointer font-medium text-brand">
                See or remove what was typed in ({f.ads.entries.length})
              </summary>
              <ul className="mt-2 divide-y divide-line">
                {f.ads.entries.map((e) => {
                  const inRange = entryShareBetween(e, f.from, f.to);
                  const span = e.fromDay === e.toDay ? shortDay(e.fromDay) : `${shortDay(e.fromDay)} to ${shortDay(e.toDay)}`;
                  return (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                      <span>
                        <span className="font-medium">{adPlatformLabel(e.platform)}</span>
                        {brands.length > 1 && <span className="text-ink-soft"> · {brandName(e.brand)}</span>}
                        <span className="text-ink-soft"> · {span}</span>
                        {e.note && <span className="text-ink-soft"> · {e.note}</span>}
                      </span>
                      <span className="flex items-center gap-4">
                        <span className="tabular-nums">
                          {gbp(e.amountMinor)}
                          {inRange !== e.amountMinor && (
                            <span className="ml-1 text-xs text-ink-soft">({gbp(inRange)} on these days)</span>
                          )}
                        </span>
                        <ActionForm
                          action={deleteAdSpendAction}
                          submitLabel="Remove"
                          className="flex items-center gap-2"
                          submitClassName="text-xs font-semibold text-red-600 hover:text-red-700"
                          confirm={`Remove ${adPlatformLabel(e.platform)} ${gbp(e.amountMinor)} for ${span}?`}
                        >
                          <input type="hidden" name="id" value={e.id} />
                        </ActionForm>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </section>
      </div>

      {/* The prices the sum uses */}
      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className={H2}>What things cost you</h2>
          <Link href="/admin/finance/costs" className="btn-secondary">
            Change these prices
          </Link>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
          {prices.map((x) => (
            <div key={x.label} className="flex flex-col justify-between gap-1">
              <dt className="text-sm text-ink-soft">{x.label}</dt>
              <dd className={`font-display text-2xl font-medium ${x.minor === null ? "text-red-600" : "text-brand-deep"}`}>
                {x.minor === null ? "Not set" : price(x.minor)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Day by day */}
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-display text-xl font-medium text-brand-deep">
          {f.granularity === "day" ? "Day by day" : f.granularity === "week" ? "Week by week" : "Month by month"}
        </h2>
        <div className="flex flex-wrap gap-2">
          <a href={exportHref("period")} className="btn-secondary">
            Export {periodWord.toLowerCase()}s (CSV)
          </a>
          <a href={exportHref("order")} className="btn-secondary">
            Export orders (CSV)
          </a>
        </div>
      </div>
      <ProfitTable
        first={periodWord}
        rows={[...f.buckets]
          .reverse()
          .map((b) => ({ key: b.key, label: b.label, href: bucketHref(b), totals: b.totals, adMinor: adsIn(b) }))}
        total={{ label: "Total", totals: t, adMinor }}
      />
      <p className="mt-2 text-xs text-ink-soft">
        Profit is the money in, less vials, packaging, fulfilment, postage{showVat ? ", VAT" : ""} and ads. Days run
        midnight to midnight, UK time.
      </p>

      {/* Everything else, out of the way until it is wanted */}
      <MoreDetail
        title="More detail"
        hint={`${f.brands.length > 0 ? "each brand, " : ""}charts, delivery, packs sold, new and returning customers`}
      >
        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
          {[
            { label: "Vials sent", value: String(t.vials) },
            { label: "Sales before delivery", value: gbp(t.goodsMinor) },
            { label: "Delivery charged", value: gbp(t.deliveryMinor) },
            { label: "Discount codes given", value: gbp(t.discountMinor) },
          ].map((x) => (
            <div key={x.label} className="card p-4">
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{x.label}</dt>
              <dd className="mt-1 font-display text-xl font-medium text-brand-deep">{x.value}</dd>
            </div>
          ))}
        </dl>

        {f.brands.length > 0 && (
          <section className="mt-6">
            <h2 className={H2}>By brand</h2>
            <ProfitTable
              first="Brand"
              rows={f.brands.map((b) => ({
                key: b.brand,
                label: brandName(b.brand),
                href: `/admin/finance?from=${f.from}&to=${f.to}&brand=${encodeURIComponent(b.brand)}`,
                totals: b.totals,
                adMinor: f.ads.byBrand.get(b.brand) ?? 0,
              }))}
              total={{ label: "All brands", totals: t, adMinor }}
            />
          </section>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="card p-6">
            <h2 className={H2}>Money in and profit</h2>
            <TakingsChart data={points} />
          </section>
          <section className="card p-6">
            <h2 className={H2}>Delivery against what it cost</h2>
            <ShippingChart data={points} />
          </section>
        </div>

        <section className="card mt-6 overflow-x-auto p-6">
          <h2 className={H2}>Delivery by option</h2>
          {f.delivery.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">No orders on these days.</p>
          ) : (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft">
                  <th className="py-2 pr-4 font-semibold">Delivery</th>
                  <th className="px-4 py-2 text-right font-semibold">Orders</th>
                  <th className="px-4 py-2 text-right font-semibold">Charged</th>
                  <th className="px-4 py-2 text-right font-semibold">Postage</th>
                  <th className="py-2 pl-4 text-right font-semibold">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {f.delivery.map((line) => {
                  const { name, detail } = describeDelivery(line);
                  return (
                    <tr key={`${line.option}:${line.priceMinor}`}>
                      <td className="py-2 pr-4">
                        <span className="font-medium">{name}</span>
                        <span className="block text-xs text-ink-soft">
                          {[detail, line.priceMinor > 0 ? `${gbp(line.priceMinor)} each` : ""].filter(Boolean).join(" · ")}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{line.orders}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{gbp(line.chargedMinor)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {gbp(line.postageMinor)}
                        {line.postageUnknown > 0 && (
                          <span className="block text-xs text-ink-soft">{line.postageUnknown} not known yet</span>
                        )}
                      </td>
                      <td
                        className={`py-2 pl-4 text-right font-medium tabular-nums ${
                          line.marginMinor < 0 ? "text-red-600" : "text-brand-deep"
                        }`}
                      >
                        {signed(line.marginMinor)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-ink-soft">
            Difference is delivery charged less postage paid, before the fulfilment fee.
          </p>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="card overflow-x-auto p-6">
            <h2 className={H2}>Packs sold</h2>
            {f.packs.length === 0 ? (
              <p className="mt-4 text-sm text-ink-soft">No orders on these days.</p>
            ) : (
              <table className="mt-4 w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft">
                    <th className="py-2 pr-4 font-semibold">Pack</th>
                    <th className="px-4 py-2 text-right font-semibold">Orders</th>
                    <th className="px-4 py-2 text-right font-semibold">Vials</th>
                    <th className="px-4 py-2 text-right font-semibold">Order value</th>
                    <th className="py-2 pl-4 text-right font-semibold">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {f.packs.map((line) => (
                    <tr key={line.pack}>
                      <td className="py-2 pr-4 font-medium">{line.label}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{line.orders}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{line.vials}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{gbp(line.goodsMinor)}</td>
                      <td className="py-2 pl-4 text-right tabular-nums text-ink-soft">{pct(line.goodsMinor, t.goodsMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-3 text-xs text-ink-soft">
              Vials include free welcome vials and free vials given on the Free vials page, sent with an order.
            </p>
          </section>

          <section className="card overflow-x-auto p-6">
            <h2 className={H2}>New and returning customers</h2>
            {f.customers.length === 0 ? (
              <p className="mt-4 text-sm text-ink-soft">No orders on these days.</p>
            ) : (
              <table className="mt-4 w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft">
                    <th className="py-2 pr-4 font-semibold">Customer</th>
                    <th className="px-4 py-2 text-right font-semibold">Orders</th>
                    <th className="px-4 py-2 text-right font-semibold">Money in</th>
                    <th className="py-2 pl-4 text-right font-semibold">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {f.customers.map((line) => (
                    <tr key={line.kind}>
                      <td className="py-2 pr-4 font-medium">
                        {line.kind === "new" ? "First order" : line.kind === "returning" ? "Ordered before" : "No email recorded"}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{line.orders}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{gbp(line.takenMinor)}</td>
                      <td className="py-2 pl-4 text-right tabular-nums text-ink-soft">{pct(line.orders, t.orders)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-3 text-xs text-ink-soft">
              Matched by email address across every order the same brand has sold.
            </p>
          </section>
        </div>
      </MoreDetail>
    </div>
  );
}
