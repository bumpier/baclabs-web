import Link from "next/link";
import { requireAdminRole } from "@/lib/adminAuth";
import type { Bucket } from "@/lib/finance/ledger";
import { loadFinance } from "@/lib/finance/query";
import { adminBrandScope, brandOptions, brandParam, defaultBrandFor, keepBrandParam } from "@/lib/admin/brand-scope";
import { AD_PLATFORMS, adPlatformLabel, adSpendBetween, adSpendTotal, entryShareBetween } from "@/lib/finance/ad-spend";
import { fulfilmentRateOn, packagingRateOn, productRateOn, rateOn } from "@/lib/finance/rates";
import { ActionForm } from "@/components/admin/ActionForm";
import { deleteAdSpendAction, saveAdSpendAction } from "./ad-spend-actions";
import { PRESETS, resolveRange } from "@/lib/finance/range";
import { daysInRange, shopDayKey } from "@/lib/saleTime";
import { ShippingChart, TakingsChart, type FinancePoint } from "@/components/admin/finance/FinanceCharts";
import { BrandBreakdown } from "@/components/admin/finance/BrandBreakdown";
import { MoreDetail } from "@/components/admin/finance/MoreDetail";
import { describeDelivery, FinanceWarningsPanel, gbp, plural, shortDay } from "@/components/admin/finance/parts";

export const dynamic = "force-dynamic";

/**
 * /admin/finance, kept to one question: what came in, what it cost, what is
 * left. The three figures at the top, the sum that makes them underneath, a
 * box to type ad spend into, and the prices the sum uses. Everything else
 * (charts, delivery, packs, customers) sits under "More detail".
 */

const PILL = "rounded-full border px-4 py-1.5 transition-colors";
const PILL_OFF = `${PILL} border-line bg-white text-ink-soft hover:border-brand`;
const PILL_ON = `${PILL} border-brand bg-brand-tint text-brand-deep`;
const TH = "px-4 py-3 font-semibold";
const TD_MONEY = "px-4 py-3 text-right tabular-nums";

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
const signed = (minor: number) => (minor < 0 ? `−${gbp(-minor)}` : gbp(minor));
/** A small price the way it is said: "25p", "£1.20". */
const price = (minor: number) => (minor < 100 ? `${minor}p` : gbp(minor));
const profitColour = (minor: number) => (minor < 0 ? "text-red-600" : "text-emerald-700");

/** "▲ 12% on the 30 days before", or nothing when there is nothing to compare with. */
function versus(current: number, previous: number | undefined, days: number): string | undefined {
  if (previous === undefined || previous === 0) return undefined;
  const period = days === 1 ? "the day before" : `the ${days} days before`;
  const change = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (change === 0) return `Level with ${period}`;
  return `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}% on ${period}`;
}

function chartPoint(b: Bucket): FinancePoint {
  const t = b.totals;
  return {
    label: b.label,
    goods: t.goodsMinor / 100,
    delivery: t.deliveryMinor / 100,
    afterCosts: t.afterCostsMinor / 100,
    postage: (t.postageMinor + t.cancelledLabelMinor) / 100,
    fulfilment: t.fulfilmentMinor / 100,
  };
}

/** One of the three figures at the top. */
function Big({ label, value, note, tone = "" }: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="card p-6">
      <p className="text-sm font-semibold text-ink-soft">{label}</p>
      <p className={`mt-2 font-display text-4xl font-medium tabular-nums ${tone || "text-brand-deep"}`}>{value}</p>
      {note && <p className="mt-2 text-sm text-ink-soft">{note}</p>}
    </div>
  );
}

/** One line of the sum: what it is, how it was worked out, and the amount taken off. */
function CostLine({ label, how, minor }: { label: string; how?: React.ReactNode; minor: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt>
        {label}
        {how && <span className="ml-2 text-xs text-ink-soft">{how}</span>}
      </dt>
      <dd className="tabular-nums text-ink-soft">{minor > 0 ? `−${gbp(minor)}` : gbp(0)}</dd>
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
  const range = resolveRange(sp, today);
  const brand = await adminBrandScope(sp.brand);
  const keep = keepBrandParam(sp.brand);
  const pinned = brandParam(sp.brand);
  const f = await loadFinance(range.from, range.to, { compare: true, brand });
  const t = f.totals;
  const p = f.previous?.totals;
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
  const prevProfitMinor = p && f.previous ? p.profitMinor - adSpendTotal(f.previous.ads) : undefined;
  const adDays = [...f.ads.byDay.keys()].filter((d) => d >= f.from && d <= f.to).length;

  // The prices in force today, as set on /admin/finance/costs.
  const vialNow = productRateOn(f.rates, today);
  const packagingNow = packagingRateOn(f.rates, today);
  const packagingSet = rateOn(f.rates, "packaging", "", today) !== null;
  const fulfilmentNow = fulfilmentRateOn(f.rates, today);
  const postageNow = [...f.serviceNames]
    .map(([code, name]) => ({ code, name, minor: rateOn(f.rates, "postage", code, today) }))
    .filter((s): s is { code: string; name: string; minor: number } => s.minor !== null);

  const points = f.buckets.map(chartPoint);
  const exportHref = (level: "period" | "order") =>
    keep(`/admin/finance/export?from=${f.from}&to=${f.to}&level=${level}`);
  const bucketHref = (b: Bucket) =>
    keep(f.granularity === "day" ? `/admin/takings?date=${b.key}` : `/admin/finance?from=${b.from}&to=${b.to}`);
  const periodWord = f.granularity === "day" ? "Day" : f.granularity === "week" ? "Week" : "Month";

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="eyebrow">Sales</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl font-medium tracking-tight text-brand-deep">Finance</h1>
        <Link href="/admin/finance/costs" className="btn-secondary">
          Change what things cost
        </Link>
      </div>

      {/* Which days */}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2 text-sm font-medium">
          {PRESETS.map((preset) => (
            <Link
              key={preset.id}
              href={keep(`/admin/finance?range=${preset.id}`)}
              className={range.preset === preset.id ? PILL_ON : PILL_OFF}
              aria-current={range.preset === preset.id ? "page" : undefined}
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
            <input key={`from-${f.from}`} id="from" name="from" type="date" defaultValue={f.from} max={today} required className="field" />
          </div>
          <div>
            <label htmlFor="to" className="label">
              To
            </label>
            <input key={`to-${f.to}`} id="to" name="to" type="date" defaultValue={f.to} max={today} required className="field" />
          </div>
          <button type="submit" className="btn-secondary">
            View
          </button>
        </form>
      </div>

      <h2 className="mt-8 font-display text-xl font-medium text-brand-deep">
        {days === 1 ? shortDay(f.from) : `${shortDay(f.from)} to ${shortDay(f.to)}`}
        {soFar && <span className="ml-2 font-sans text-sm text-ink-soft">so far</span>}
      </h2>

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

      {adMinor === 0 && t.takenMinor > 0 && (
        <p className="alert-note mt-4">
          No ad spend has been typed in for these days, so the profit above has no ads taken off.{" "}
          <a href="#ads" className="link">
            Add ad spend
          </a>
          .
        </p>
      )}

      <FinanceWarningsPanel warnings={f.warnings} serviceNames={f.serviceNames} />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-5">
        {/* The sum */}
        <section className="card p-6 lg:col-span-3">
          <h2 className="font-display text-lg font-medium text-brand-deep">How the profit is worked out</h2>
          <dl className="mt-3 divide-y divide-line text-sm">
            <div className="flex items-baseline justify-between gap-4 py-2.5 font-semibold text-brand-deep">
              <dt>
                Money in
                <span className="ml-2 text-xs font-normal text-ink-soft">
                  what customers paid, {gbp(t.deliveryMinor)} of it for delivery
                </span>
              </dt>
              <dd className="tabular-nums">{gbp(t.takenMinor)}</dd>
            </div>
            <CostLine
              label="Vials"
              how={
                t.productMinor === t.vials * vialNow
                  ? `${plural(t.vials, "vial")} × ${price(vialNow)}`
                  : plural(t.vials, "vial")
              }
              minor={t.productMinor}
            />
            <CostLine
              label="Packaging"
              how={
                packagingSet ? (
                  plural(t.packages, "parcel")
                ) : (
                  <Link href="/admin/finance/costs" className="link">
                    no price set yet
                  </Link>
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
              <dd className={`tabular-nums ${profitColour(profitMinor)}`}>{signed(profitMinor)}</dd>
            </div>
          </dl>
          <ul className="mt-4 space-y-1 text-xs text-ink-soft">
            {adMinor > 0 && (
              <li>
                Every £1 spent on ads brought in {gbp(Math.round((t.takenMinor * 100) / adMinor))} of sales.
              </li>
            )}
            {t.welcomeVials + t.giftVials > 0 && (
              <li>
                Vials include {plural(t.welcomeVials + t.giftVials, "free vial")} sent with orders: they cost the same.
              </li>
            )}
            {t.cancelledOrders > 0 && (
              <li>
                {plural(t.cancelledOrders, "cancelled order")} ({gbp(t.cancelledMinor)}) left out
                {t.cancelledLabelMinor > 0 ? `; ${gbp(t.cancelledLabelMinor)} of postage on them is still counted` : ""}.
              </li>
            )}
            <li>Card fees (Stripe, PayPal) are not taken off: the shop does not record them.</li>
          </ul>
        </section>

        <div className="space-y-6 lg:col-span-2">
          {/* Ad spend */}
          <section id="ads" className="card scroll-mt-6 p-6">
            <h2 className="font-display text-lg font-medium text-brand-deep">Add ad spend</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Pick the day, type what Meta and Google say you spent, save.{" "}
              {adMinor > 0
                ? `So far: ${gbp(adMinor)}, entered for ${adDays} of these ${plural(days, "day")}.`
                : "Nothing entered for these days yet."}
            </p>
            <ActionForm action={saveAdSpendAction} submitLabel="Save ad spend" className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ad-from" className="label">
                    Day
                  </label>
                  <input id="ad-from" name="fromDay" type="date" defaultValue={today} max={today} required className="field w-full" />
                </div>
                <div>
                  <label htmlFor="ad-to" className="label">
                    Until (only for several days)
                  </label>
                  <input id="ad-to" name="toDay" type="date" max={today} className="field w-full" />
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
                  <select id="ad-brand" name="brand" defaultValue={defaultBrandFor(brand)} className="field w-full">
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <input type="hidden" name="brand" value={defaultBrandFor(brand)} />
              )}
            </ActionForm>
            <p className="mt-3 text-xs text-ink-soft">
              Leave a box empty if you spent nothing there. Several days at once are shared out evenly. Saving the same
              day again replaces the figure.
            </p>
            {f.ads.entries.length > 0 && (
              <details className="mt-4 border-t border-line pt-3 text-sm">
                <summary className="cursor-pointer font-medium text-brand">
                  See or remove what was entered ({f.ads.entries.length})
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

          {/* The prices the sum uses */}
          <section className="card p-6">
            <h2 className="font-display text-lg font-medium text-brand-deep">What things cost you</h2>
            <dl className="mt-3 divide-y divide-line text-sm">
              <div className="flex justify-between gap-4 py-2">
                <dt>One vial</dt>
                <dd className="tabular-nums">{price(vialNow)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt>Packaging, per parcel</dt>
                <dd className={packagingSet ? "tabular-nums" : "font-semibold text-red-600"}>
                  {packagingSet ? price(packagingNow) : "Not set"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt>Fulfilment, per parcel</dt>
                <dd className="tabular-nums">{price(fulfilmentNow)}</dd>
              </div>
              {postageNow.map((s) => (
                <div key={s.code} className="flex justify-between gap-4 py-2">
                  <dt>Postage: {s.name}</dt>
                  <dd className="tabular-nums">{price(s.minor)}</dd>
                </div>
              ))}
            </dl>
            <Link href="/admin/finance/costs" className="btn-secondary mt-4 inline-flex">
              Change these prices
            </Link>
          </section>
        </div>
      </div>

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
      <div className="card mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft">
              <th className={TH}>{periodWord}</th>
              <th className={`${TH} text-right`}>Orders</th>
              <th className={`${TH} text-right`}>Money in</th>
              <th className={`${TH} text-right`}>Costs</th>
              <th className={`${TH} text-right`}>Ads</th>
              <th className={`${TH} text-right`}>Profit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {[...f.buckets].reverse().map((b) => {
              const bt = b.totals;
              const bAd = adSpendTotal(adSpendBetween(f.ads.byDay, b.from, b.to));
              const bProfit = bt.profitMinor - bAd;
              const empty = bt.orders === 0 && bt.cancelledLabelMinor === 0 && bAd === 0;
              return (
                <tr key={b.key} className={empty ? "text-ink-soft" : "hover:bg-brand-tint/40"}>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Link href={bucketHref(b)} className="font-medium text-brand hover:text-brand-deep">
                      {b.label}
                    </Link>
                  </td>
                  <td className={TD_MONEY}>{bt.orders}</td>
                  <td className={TD_MONEY}>{gbp(bt.takenMinor)}</td>
                  <td className={TD_MONEY}>{gbp(bt.takenMinor - bt.profitMinor)}</td>
                  <td className={TD_MONEY}>{gbp(bAd)}</td>
                  <td className={`${TD_MONEY} font-semibold ${empty ? "" : profitColour(bProfit)}`}>{signed(bProfit)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-line font-semibold text-brand-deep">
              <td className="px-4 py-3 text-xs uppercase tracking-wider text-ink-soft">Total</td>
              <td className={TD_MONEY}>{t.orders}</td>
              <td className={TD_MONEY}>{gbp(t.takenMinor)}</td>
              <td className={TD_MONEY}>{gbp(costsMinor - adMinor)}</td>
              <td className={TD_MONEY}>{gbp(adMinor)}</td>
              <td className={`${TD_MONEY} ${profitColour(profitMinor)}`}>{signed(profitMinor)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-soft">
        Costs are vials, packaging, fulfilment and postage{showVat ? ", and VAT" : ""}. Days run midnight to midnight,
        UK time.
      </p>

      {/* Everything else, out of the way until it is wanted */}
      <MoreDetail title="More detail" hint="charts, delivery, packs sold, new and returning customers">

        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
          {[
            { label: "Vials sent", value: String(t.vials) },
            { label: "Sales before delivery", value: gbp(t.goodsMinor) },
            { label: "Delivery charged", value: gbp(t.deliveryMinor) },
            { label: "Discount codes given", value: gbp(t.discountMinor) },
          ].map((x) => (
            <div key={x.label} className="card p-4">
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{x.label}</dt>
              <dd className="mt-1 font-display text-xl font-medium tabular-nums text-brand-deep">{x.value}</dd>
            </div>
          ))}
        </dl>

        <BrandBreakdown
          brands={f.brands}
          total={t}
          hrefFor={(id) => `/admin/finance?from=${f.from}&to=${f.to}&brand=${encodeURIComponent(id)}`}
          className="mt-6"
        />

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="font-display text-lg font-medium text-brand-deep">Takings</h2>
          <TakingsChart data={points} />
        </section>
        <section className="card p-6">
          <h2 className="font-display text-lg font-medium text-brand-deep">Delivery against what it cost</h2>
          <ShippingChart data={points} />
        </section>
      </div>

      <div className="mt-6">
        <section className="card overflow-x-auto p-6">
          <h2 className="font-display text-lg font-medium text-brand-deep">Delivery by option</h2>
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
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto p-6">
          <h2 className="font-display text-lg font-medium text-brand-deep">Packs sold</h2>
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
          <p className="mt-3 text-xs text-ink-soft">Vials include free welcome vials and free vials given on the Free vials page, sent with an order.</p>
        </section>

        <section className="card overflow-x-auto p-6">
          <h2 className="font-display text-lg font-medium text-brand-deep">New and returning customers</h2>
          {f.customers.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">No orders on these days.</p>
          ) : (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft">
                  <th className="py-2 pr-4 font-semibold">Customer</th>
                  <th className="px-4 py-2 text-right font-semibold">Orders</th>
                  <th className="px-4 py-2 text-right font-semibold">Taken</th>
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
          <p className="mt-3 text-xs text-ink-soft">Matched by email address across every order the same brand has sold.</p>
        </section>
      </div>
      </MoreDetail>
    </div>
  );
}
