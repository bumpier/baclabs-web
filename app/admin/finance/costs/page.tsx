import Link from "next/link";
import type { CostRate } from "@prisma/client";
import { requireAdminRole } from "@/lib/adminAuth";
import { prisma } from "@/lib/db";
import { vatRegisteredFrom } from "@/lib/finance/query";
import {
  DEFAULT_FULFILMENT_MINOR,
  DEFAULT_PRODUCT_MINOR,
  FROM_THE_START,
  VAT_RATE_PERCENT,
  rateOn,
  serviceLabels,
} from "@/lib/finance/rates";
import { shopDayKey } from "@/lib/saleTime";
import { ActionForm } from "@/components/admin/ActionForm";
import { price, shortDay } from "@/components/admin/finance/parts";
import {
  deleteCostRateAction,
  saveFulfilmentRateAction,
  savePackagingRateAction,
  savePostageRateAction,
  saveProductRateAction,
  saveVatAction,
} from "./actions";

export const dynamic = "force-dynamic";

const fromLabel = (day: string) => (day === FROM_THE_START ? "from the start" : `from ${shortDay(day)}`);

function RateFields({ idPrefix, placeholder = "1.00" }: { idPrefix: string; placeholder?: string }) {
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-amount`} className="label">
          New price (£)
        </label>
        <input
          id={`${idPrefix}-amount`}
          name="amount"
          inputMode="decimal"
          placeholder={placeholder}
          required
          className="field w-28"
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-from`} className="label">
          Starting from (blank = always)
        </label>
        <input id={`${idPrefix}-from`} name="from" type="date" className="field" />
      </div>
    </>
  );
}

/** Each price a cost has had, newest first, each removable. */
function History({ rates, today }: { rates: CostRate[]; today: string }) {
  if (rates.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {rates.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="tabular-nums">
            {price(r.amountMinor)} {fromLabel(r.effectiveFrom)}{" "}
            {r.effectiveFrom > today && <span className="text-ink-soft">(not yet)</span>}
          </span>
          <ActionForm
            action={deleteCostRateAction}
            submitLabel="Remove"
            className="flex items-center gap-2"
            submitClassName="text-xs font-semibold text-red-600 hover:text-red-700"
            confirm={`Remove ${price(r.amountMinor)} ${fromLabel(r.effectiveFrom)}? Days it covered go back to the price before it.`}
          >
            <input type="hidden" name="id" value={r.id} />
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}

/** One price paid per vial or per parcel: what it is now, what it has been, and a box for a new one. */
function UnitCost({
  id,
  title,
  about,
  unit,
  now,
  fallback,
  rates,
  today,
  action,
  placeholder,
}: {
  id: string;
  title: string;
  about: string;
  unit: string;
  /** The saved price in force today, or null when none is. */
  now: number | null;
  /** What is used while nothing is saved, or null when that is nothing at all. */
  fallback: number | null;
  rates: CostRate[];
  today: string;
  action: Parameters<typeof ActionForm>[0]["action"];
  placeholder: string;
}) {
  const shown = now ?? fallback;
  return (
    <section id={id} className="card mt-4 scroll-mt-6 p-6">
      <h2 className="font-display text-lg font-medium text-brand-deep">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{about}</p>
      {shown === null ? (
        <p className="mt-4 text-sm font-semibold text-red-600">No price set, so none is taken off the profit.</p>
      ) : (
        <p className="mt-4 font-display text-2xl font-medium text-brand-deep">
          {price(shown)}{" "}
          <span className="font-sans text-sm text-ink-soft">
            {unit}
            {now === null ? ", used until you save a different price" : ""}
          </span>
        </p>
      )}
      <History rates={rates} today={today} />
      <ActionForm
        action={action}
        submitLabel="Save price"
        submitClassName="btn-secondary"
        className="mt-5 flex flex-wrap items-end gap-3"
      >
        <RateFields idPrefix={id} placeholder={placeholder} />
      </ActionForm>
    </section>
  );
}

interface ServiceRow {
  code: string;
  /** What the shop calls it (serviceLabels). */
  name: string;
  detail: string[];
  active: boolean;
  /** Offered at checkout: linked to a delivery option on the Shipping page. */
  linked: boolean;
  /** Live labels bought on it. */
  used: number;
  /** Today's price for one label, or null when none is saved. */
  now: number | null;
}

/** Each delivery service with its price now, the prices before it, and a box for a new one. */
function PostageList({ rows, rates, today }: { rows: ServiceRow[]; rates: CostRate[]; today: string }) {
  return (
    <ul className="mt-4 divide-y divide-line">
      {rows.map((s) => (
        <li key={s.code} className="py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="font-medium">
                {s.name} {!s.active && <span className="ml-1 text-xs text-ink-soft">(inactive)</span>}
              </p>
              <p className="text-xs text-ink-soft">
                {[...s.detail, s.code, s.used > 0 ? `${s.used} label${s.used === 1 ? "" : "s"} bought` : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <p
              className={
                s.now !== null
                  ? "font-semibold text-brand-deep"
                  : `text-sm ${s.used > 0 ? "font-semibold text-red-600" : "text-ink-soft"}`
              }
            >
              {s.now === null ? "No price set" : `${price(s.now)} a label`}
            </p>
          </div>
          <History rates={rates.filter((r) => r.kind === "postage" && r.key === s.code)} today={today} />
          <ActionForm
            action={savePostageRateAction}
            submitLabel="Save price"
            submitClassName="btn-secondary"
            className="mt-3 flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="serviceCode" value={s.code} />
            <RateFields idPrefix={`postage-${s.code}`} placeholder="2.50" />
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminCostsPage() {
  await requireAdminRole("ADMIN");
  const today = shopDayKey(new Date());

  const [rates, services, labelled, vatFrom] = await Promise.all([
    prisma.costRate.findMany({ orderBy: [{ effectiveFrom: "desc" }] }),
    prisma.postalService.findMany({ orderBy: [{ active: "desc" }, { priority: "asc" }, { name: "asc" }] }),
    // Services real labels were bought on, which may no longer be listed.
    prisma.shipment.groupBy({
      by: ["serviceCode", "serviceName"],
      where: { environment: "live", status: "CREATED" },
      _count: { _all: true },
    }),
    vatRegisteredFrom(),
  ]);

  const ofKind = (kind: string) => rates.filter((r) => r.kind === kind);
  const labelCount = new Map<string, number>();
  for (const l of labelled) labelCount.set(l.serviceCode, (labelCount.get(l.serviceCode) ?? 0) + l._count._all);

  const listed = new Set(services.map((s) => s.code));
  const unlisted = new Map<string, string>();
  for (const l of labelled) {
    if (!listed.has(l.serviceCode) && !unlisted.has(l.serviceCode)) unlisted.set(l.serviceCode, l.serviceName);
  }
  const labels = serviceLabels(services);
  const rows: ServiceRow[] = [
    ...services.map((s) => ({
      code: s.code,
      name: labels.get(s.code) ?? s.name,
      detail: [
        s.deliveryOption === "next_day" ? "Next day" : s.deliveryOption === "standard" ? "Standard" : "",
        labels.get(s.code) === s.name ? "" : s.name,
      ],
      active: s.active,
      linked: s.deliveryOption !== "",
    })),
    ...[...unlisted].map(([code, name]) => ({
      code,
      name: name || code,
      detail: ["No longer listed"],
      active: false,
      linked: false,
    })),
  ].map((s) => ({ ...s, used: labelCount.get(s.code) ?? 0, now: rateOn(rates, "postage", s.code, today) }));
  // A service never bought, priced or offered at checkout costs nothing, so its missing price is no problem.
  const inUse = rows.filter((s) => s.used > 0 || s.now !== null || s.linked);
  const unused = rows.filter((s) => !inUse.includes(s));

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <p className="eyebrow">Finance</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl font-medium tracking-tight text-brand-deep">What things cost</h1>
        <Link href="/admin/finance" className="btn-secondary">
          ← Finance
        </Link>
      </div>
      <div className="mt-4 max-w-3xl space-y-2 text-sm text-ink-soft">
        <p>
          Type in what you pay for each thing. The Finance page takes these off the money coming in to work out the
          profit. Ad spend is typed in on the{" "}
          <Link href="/admin/finance#ads" className="link">
            Finance page
          </Link>
          .
        </p>
        <p>
          Correcting a price? Leave the date empty. Has the price gone up or down? Pick the day it changed, and earlier
          days keep the old one. For pence, type 0.25 for 25p.
          {vatFrom ? " Enter prices less any VAT you reclaim." : ""}
        </p>
      </div>

      <div className="mt-4">
        <UnitCost
          id="product"
          title="Vials"
          about="What one vial costs you from the supplier. Counted on every vial sent, free ones included."
          unit="a vial"
          now={rateOn(rates, "product", "", today)}
          fallback={DEFAULT_PRODUCT_MINOR}
          rates={ofKind("product")}
          today={today}
          action={saveProductRateAction}
          placeholder="0.25"
        />
        <UnitCost
          id="packaging"
          title="Packaging"
          about="The box, padding and anything else that goes round one parcel. Counted once per parcel."
          unit="a parcel"
          now={rateOn(rates, "packaging", "", today)}
          fallback={null}
          rates={ofKind("packaging")}
          today={today}
          action={savePackagingRateAction}
          placeholder="0.40"
        />
        <UnitCost
          id="fulfilment"
          title="Fulfilment"
          about="What the fulfilment company charges to pack and send one parcel. An order with two labels is two parcels; a cancelled order is none."
          unit="a parcel"
          now={rateOn(rates, "fulfilment", "", today)}
          fallback={DEFAULT_FULFILMENT_MINOR}
          rates={ofKind("fulfilment")}
          today={today}
          action={saveFulfilmentRateAction}
          placeholder="1.00"
        />
      </div>

      <section className="card mt-4 p-6">
        <h2 className="font-display text-lg font-medium text-brand-deep">Postage (delivery)</h2>
        <p className="mt-1 text-sm text-ink-soft">
          What one label costs you with each carrier. Counted on every label bought; cancelled labels and test labels
          cost nothing.
        </p>
        {inUse.length === 0 ? (
          <p className="mt-4 text-sm text-ink-soft">
            No delivery services in use yet. Set them up on the{" "}
            <Link href="/admin/shipping" className="link">
              Shipping
            </Link>{" "}
            page.
          </p>
        ) : (
          <PostageList rows={inUse} rates={rates} today={today} />
        )}
        {unused.length > 0 && (
          <details className="mt-2 border-t border-line pt-4">
            <summary className="cursor-pointer text-sm font-medium text-brand">
              Services you have not used ({unused.length})
            </summary>
            <PostageList rows={unused} rates={rates} today={today} />
          </details>
        )}
      </section>

      <section className="card mt-4 p-6">
        <h2 className="font-display text-lg font-medium text-brand-deep">VAT</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {vatFrom
            ? `VAT registered from ${shortDay(vatFrom)}. From that day, the ${VAT_RATE_PERCENT}% VAT inside takings is taken off before costs.`
            : "Not VAT registered: takings carry no VAT."}{" "}
          Everything sold is treated as standard-rated. Once registered, add cost prices without the VAT you
          reclaim, starting from the registration day.
        </p>
        <ActionForm action={saveVatAction} submitLabel="Save" submitClassName="btn-secondary" className="mt-4 space-y-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="registered" defaultChecked={!!vatFrom} />
            VAT registered
          </label>
          <div>
            <label htmlFor="vatFrom" className="label">
              Registered from
            </label>
            <input id="vatFrom" name="vatFrom" type="date" defaultValue={vatFrom ?? ""} className="field" />
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
