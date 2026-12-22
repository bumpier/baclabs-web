import { prisma } from "@/lib/db";
import { allBrands } from "@/brands/registry";
import { ALL_BRANDS_SCOPE, ordersWhere, type BrandScope } from "@/lib/admin/brand-scope";
import { SOLD_STATUSES, takingsWhere } from "@/lib/dailyTakings";
import {
  brandMix,
  bucket,
  customerMix,
  deliveryMix,
  firstOrders,
  ledgerRow,
  packMix,
  summarise,
  warnings,
} from "@/lib/finance/ledger";
import { adSpendBetween, adSpendByBrand, adSpendByDay } from "@/lib/finance/ad-spend";
import { granularityFor, previousRange, type DayRange } from "@/lib/finance/range";
import { serviceLabels } from "@/lib/finance/rates";
import { readSetting, SETTING_KEYS } from "@/lib/settings";
import { daysInRange, parseDayKey, shopDayKey, shopRangeBounds } from "@/lib/saleTime";

/** The VAT registration day, or null while the shop is not registered. */
export async function vatRegisteredFrom(): Promise<string | null> {
  return parseDayKey((await readSetting(SETTING_KEYS.vatRegisteredFrom)) ?? undefined);
}

/**
 * The UK day of the first sale in the brand scope, where an "all time"
 * export starts, or null before there is one. The earlier of both columns,
 * so an order whose paidAt somehow predates its createdAt still falls inside
 * the range.
 */
export async function firstSaleDay(brand: BrandScope = ALL_BRANDS_SCOPE): Promise<string | null> {
  const { _min } = await prisma.order.aggregate({
    where: takingsWhere(new Date(0), new Date(), brand),
    _min: { paidAt: true, createdAt: true },
  });
  const times = [_min.paidAt, _min.createdAt].filter((d): d is Date => d !== null);
  if (times.length === 0) return null;
  return shopDayKey(new Date(Math.min(...times.map((d) => d.getTime()))));
}

/** The latest day with ad spend typed in for a brand, or null before there is any. */
export async function lastAdSpendDay(brandId: string): Promise<string | null> {
  const { _max } = await prisma.adSpend.aggregate({ where: { brand: brandId }, _max: { toDay: true } });
  return _max.toDay;
}

/**
 * Everything /admin/finance shows for the UK days `from` to `to`, and the
 * same figures for the period before when `compare` is set, in one brand or
 * every brand (lib/admin/brand-scope.ts). One order query covers both
 * periods; the split is done here.
 */
export async function loadFinance(
  from: string,
  to: string,
  { compare, brand = ALL_BRANDS_SCOPE }: { compare: boolean; brand?: BrandScope }
) {
  const previous: DayRange | null = compare ? previousRange({ from, to }) : null;
  const { start, end } = shopRangeBounds(previous?.from ?? from, to);

  const adFrom = previous?.from ?? from;
  const [orders, rates, vatFrom, sold, services, adEntries] = await Promise.all([
    prisma.order.findMany({
      where: takingsWhere(start, end, brand),
      include: { shipments: { select: { status: true, environment: true, serviceCode: true, createdAt: true } } },
    }),
    prisma.costRate.findMany(),
    vatRegisteredFrom(),
    // Every sold order's email, to tell a first order from a repeat one
    // within its brand (customerKey). Small: one short row per order sold.
    prisma.order.findMany({
      // Sales only: a plan box or an upgrade is never anyone's first order.
      where: ordersWhere({ brand, status: { in: SOLD_STATUSES }, kind: "sale", customerEmail: { not: "" } }),
      select: { id: true, brand: true, customerEmail: true, paidAt: true, createdAt: true },
    }),
    prisma.postalService.findMany({ select: { code: true, name: true, deliveryOption: true } }),
    // Ad spend entries touching either period, in the brand scope.
    prisma.adSpend.findMany({
      where: {
        fromDay: { lte: to },
        toDay: { gte: adFrom },
        ...(brand === ALL_BRANDS_SCOPE ? {} : { brand }),
      },
      orderBy: [{ fromDay: "desc" }, { createdAt: "desc" }],
    }),
  ]);
  const adByDay = adSpendByDay(adEntries, adFrom, to);
  const brandIds = allBrands().map((b) => b.id);

  const ctx = { rates, vatFrom, firstOrderByEmail: firstOrders(sold) };
  const all = orders.map((o) => ledgerRow(o, ctx)).sort((a, b) => a.saleTime.getTime() - b.saleTime.getTime());
  const rows = all.filter((r) => r.day >= from && r.day <= to);
  const granularity = granularityFor(daysInRange(from, to));

  return {
    from,
    to,
    brand,
    rows,
    totals: summarise(rows),
    previous: previous && {
      ...previous,
      totals: summarise(all.filter((r) => r.day >= previous.from && r.day <= previous.to)),
      ads: adSpendBetween(adByDay, previous.from, previous.to),
    },
    ads: {
      total: adSpendBetween(adByDay, from, to),
      byDay: adByDay,
      /** Pence by brand id, to set against `brands` below. */
      byBrand: adSpendByBrand(adEntries, brandIds, from, to),
      /** The entries touching these days, newest first, to list and remove. */
      entries: adEntries.filter((e) => e.toDay >= from),
    },
    granularity,
    buckets: bucket(rows, from, to, granularity),
    // Every brand at once: each brand's own figures too. [] for one brand.
    brands: brand === ALL_BRANDS_SCOPE ? brandMix(rows, brandIds) : [],
    delivery: deliveryMix(rows),
    packs: packMix(rows),
    customers: customerMix(rows),
    warnings: warnings(rows),
    /** Every price saved on /admin/finance/costs, to show what is in force. */
    rates,
    vatFrom,
    serviceNames: serviceLabels(services),
  };
}

export type Finance = Awaited<ReturnType<typeof loadFinance>>;
