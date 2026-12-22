import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { brand } from "@/config/brand";
import { pageMetadata } from "@/lib/seo";
import { rateLimit } from "@/lib/rateLimit";
import { formatSaleDateTime } from "@/lib/saleTime";
import { extractOrderId, getTrackingView, looksLikePartialRef, type TrackingView } from "@/lib/order-tracking";

/**
 * Track your order: paste the order reference from any order email and see
 * where the parcel is (lib/order-tracking.ts). A plain GET form, so it works
 * without JavaScript and the result can be bookmarked or refreshed.
 */
export const dynamic = "force-dynamic";

const BASE_META = pageMetadata({
  title: "Track your order",
  description: `Paste the order reference from your ${brand.name} confirmation email to see where your order is.`,
  path: "/track",
});

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}): Promise<Metadata> {
  const { order } = await searchParams;
  // A looked-up result is one customer's order, not a page for search.
  return order ? { ...BASE_META, robots: { index: false, follow: false } } : BASE_META;
}

/** Lookups per IP per window: far above any customer, far below a scan. */
const LOOKUPS = 30;
const WINDOW_MS = 10 * 60_000;

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

type Outcome =
  | { kind: "empty" }
  | { kind: "partial" }
  | { kind: "invalid" }
  | { kind: "limited" }
  | TrackingView;

async function lookUp(raw: string | undefined): Promise<Outcome> {
  const input = (raw ?? "").slice(0, 400);
  if (!input.trim()) return { kind: "empty" };
  const id = extractOrderId(input);
  if (!id) return looksLikePartialRef(input) ? { kind: "partial" } : { kind: "invalid" };
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`track:${ip}`, LOOKUPS, WINDOW_MS)) return { kind: "limited" };
  return getTrackingView(id);
}

function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="alert-error mt-6 text-base">
      {children}
    </p>
  );
}

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order: raw } = await searchParams;
  const result = await lookUp(raw);
  const contactEmail = brand.contact.email;

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-14 sm:px-8 sm:py-20">
      <h1 className="text-3xl">Track your order</h1>
      <p className="measure mt-3 text-base text-ink-soft">
        Paste the order reference from your confirmation email. It is at the bottom of every order email, after
        &ldquo;Order reference&rdquo;.
      </p>

      <form method="get" action="/track" className="mt-8">
        <label htmlFor="order" className="label">
          Order reference
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="order"
            name="order"
            type="text"
            required
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={400}
            defaultValue={raw ?? ""}
            placeholder="e.g. 1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"
            className="field tabular sm:flex-1"
          />
          <button type="submit" className="btn-cta sm:w-auto">
            Track order
          </button>
        </div>
      </form>

      {result.kind === "partial" ? (
        <Problem>
          That looks like only part of the reference. Paste the whole thing from your email: 36 characters, with
          dashes, like 1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d.
        </Problem>
      ) : result.kind === "invalid" ? (
        <Problem>
          That is not an order reference. Look for &ldquo;Order reference&rdquo; at the bottom of your confirmation
          email and paste what follows it.
        </Problem>
      ) : result.kind === "limited" ? (
        <Problem>Too many lookups in a short time. Please wait a few minutes and try again.</Problem>
      ) : result.kind === "not_found" ? (
        <Problem>
          We could not find an order with that reference. Check it matches the one in your email exactly.
        </Problem>
      ) : result.kind === "awaiting_payment" ? (
        <section className="panel mt-8 p-5 sm:p-6" aria-live="polite">
          <h2 className="text-xl">Waiting for payment</h2>
          <p className="mt-2 text-base text-ink-soft">
            Order placed {DAY.format(result.placedAt)}. We have not received payment for it yet, so it has not been
            sent. If you have paid, it can take a few minutes to come through.
          </p>
        </section>
      ) : result.kind === "cancelled" ? (
        <section className="panel mt-8 p-5 sm:p-6" aria-live="polite">
          <h2 className="text-xl">This order was cancelled</h2>
          <p className="mt-2 text-base text-ink-soft">
            Order placed {DAY.format(result.placedAt)}. It will not be sent.
          </p>
        </section>
      ) : result.kind === "tracking" ? (
        <section className="panel mt-8 p-5 sm:p-6" aria-live="polite" aria-labelledby="status-heading">
          <p className="text-sm text-ink-soft">
            Order placed <time dateTime={result.placedAt.toISOString()}>{DAY.format(result.placedAt)}</time>
          </p>
          <h2 id="status-heading" className="mt-1 text-2xl">
            {result.headline}
          </h2>
          <p className="measure mt-2 text-base text-ink-soft">{result.detail}</p>

          {result.problem ? (
            <p className="alert-error mt-4">
              The carrier has reported a problem with this delivery
              {result.latestEvent ? <>: &ldquo;{result.latestEvent}&rdquo;</> : null}. Check the carrier&rsquo;s
              tracking below, or get in touch and we will sort it out.
            </p>
          ) : null}

          <ol className="mt-6 space-y-0" aria-label="Order progress">
            {result.steps.map((s, i) => {
              const last = i === result.steps.length - 1;
              const current = s.done && (last || !result.steps[i + 1]!.done);
              return (
                <li key={s.key} className="relative flex gap-4 pb-6 last:pb-0">
                  {!last ? (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-0.5 ${
                        result.steps[i + 1]!.done ? "bg-brand" : "bg-line"
                      }`}
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                      s.done ? "border-brand bg-brand text-white" : "border-line bg-surface"
                    }`}
                  >
                    {s.done ? (
                      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : null}
                  </span>
                  <div>
                    <p className={`text-base ${s.done ? "font-semibold text-ink" : "text-ink-soft"}`}>
                      {s.label}
                      <span className="sr-only">{s.done ? (current ? " (current stage)" : " (done)") : " (not yet)"}</span>
                    </p>
                    {s.done && s.at ? (
                      <p className="text-sm text-ink-soft">
                        <time dateTime={s.at.toISOString()}>{formatSaleDateTime(s.at)}</time>
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>

          {result.trackingNumber || result.latestEvent ? (
            <dl className="mt-6 space-y-2 border-t border-line pt-4 text-base text-ink-soft">
              {result.carrier ? (
                <div>
                  <dt className="inline">Carrier </dt>
                  <dd className="inline text-ink">{result.carrier}</dd>
                </div>
              ) : null}
              {result.trackingNumber ? (
                <div>
                  <dt className="inline">Tracking number </dt>
                  <dd className="inline">
                    {result.trackingUrl ? (
                      <a href={result.trackingUrl} target="_blank" rel="noopener noreferrer" className="link tabular">
                        {result.trackingNumber}
                        <span className="sr-only"> (opens the carrier&rsquo;s tracking in a new tab)</span>
                      </a>
                    ) : (
                      <span className="tabular font-medium text-ink">{result.trackingNumber}</span>
                    )}
                  </dd>
                </div>
              ) : null}
              {result.latestEvent && !result.problem ? (
                <div>
                  <dt className="inline">Latest from the carrier </dt>
                  <dd className="inline text-ink">
                    {result.latestEvent}
                    {result.latestEventAt ? `, ${formatSaleDateTime(result.latestEventAt)}` : ""}
                  </dd>
                </div>
              ) : null}
              {result.trackingNumber && result.status === "packed" ? (
                <p className="text-sm">
                  The tracking number starts showing updates once {result.carrier || "the carrier"} has your parcel.
                </p>
              ) : null}
            </dl>
          ) : null}

          <p className="mt-6 text-sm">
            <Link href={`/order-confirmation/${result.id}`} className="link">
              View your order details
            </Link>
          </p>
        </section>
      ) : null}

      <p className="mt-10 text-sm text-ink-soft">
        Can&rsquo;t find your reference, or something not right?{" "}
        {contactEmail ? (
          <>
            Email{" "}
            <a href={`mailto:${contactEmail}`} className="link">
              {contactEmail}
            </a>{" "}
            or{" "}
            <Link href="/contact" className="link">
              use the contact form
            </Link>
            .
          </>
        ) : (
          <Link href="/contact" className="link">
            Get in touch
          </Link>
        )}
      </p>
    </div>
  );
}
