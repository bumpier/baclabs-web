import { brand } from "@/config/brand";

/**
 * Positive reviews read straight from Trustpilot's public Business Units API,
 * for the home page's review cards (components/funnel/TrustpilotReviewCards).
 *
 *   GET https://api.trustpilot.com/v1/business-units/{id}/reviews?stars=4,5
 *   GET https://api.trustpilot.com/v1/business-units/{id}   (total + score)
 *
 * Needs TRUSTPILOT_API_KEY at runtime (Trustpilot Business → Integrations →
 * API). Without it, or with no 4–5 star reviews yet, this returns null and
 * the cards render nothing.
 *
 * Only 4 and 5-star reviews are shown. The cards say so and link to every
 * review on Trustpilot, with the total count, so the selection is never
 * passed off as the whole picture (CMA guidance under the DMCC Act 2024 on
 * presenting reviews selectively). The set is never turned into
 * AggregateRating or Review structured data: a filtered set would misstate
 * the rating, and Google ignores self-serving third-party review markup.
 */

const API = "https://api.trustpilot.com/v1";
/** The lowest star rating shown. */
export const MIN_STARS = 4;
/** How many cards at most. */
const MAX_REVIEWS = 6;
/** Longest review body kept, in characters; the card links to the rest. */
const MAX_TEXT = 320;
/** Trustpilot is asked at most this often; the answer is shared meanwhile. */
const CACHE_MS = 60 * 60_000;
/** After a failure, wait this long before asking again. */
const RETRY_MS = 5 * 60_000;

export interface TrustpilotReviewCard {
  id: string;
  author: string;
  stars: number;
  title: string;
  text: string;
  /** True when `text` was cut short. */
  truncated: boolean;
  /** ISO date-time. */
  createdAt: string;
  url: string;
}

export interface TrustpilotReviewSet {
  reviews: TrustpilotReviewCard[];
  /** Every review on the profile, all ratings. Null when Trustpilot did not say. */
  totalReviews: number | null;
  /** The profile's TrustScore, all ratings. Null when Trustpilot did not say. */
  trustScore: number | null;
  profileUrl: string;
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Cut at a word boundary, never mid-word. */
function clip(text: string, max: number): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return { text: `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, "")}…`, truncated: true };
}

/**
 * Trustpilot's review list, read defensively: anything that is not a 4–5
 * star review with an author and some words is dropped, so a change in the
 * API's shape shows fewer cards, never a broken or negative one.
 */
export function parseReviews(json: unknown, profileUrl: string): TrustpilotReviewCard[] {
  const list = (json as { reviews?: unknown } | null)?.reviews;
  if (!Array.isArray(list)) return [];
  const out: TrustpilotReviewCard[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const stars = num(r.stars);
    if (stars === null || stars < MIN_STARS || stars > 5) continue;
    const id = str(r.id);
    const author = str((r.consumer as Record<string, unknown> | undefined)?.displayName);
    const title = str(r.title);
    const body = str(r.text);
    const createdAt = str(r.createdAt);
    if (!id || !author || (!title && !body) || Number.isNaN(Date.parse(createdAt))) continue;
    const { text, truncated } = clip(body.replace(/\s+/g, " "), MAX_TEXT);
    out.push({
      id,
      author,
      stars,
      title,
      text,
      truncated,
      createdAt,
      // Trustpilot's own page for the review; the profile if the id is odd.
      url: /^[a-f0-9]{24}$/i.test(id) ? `https://uk.trustpilot.com/reviews/${id}` : profileUrl,
    });
    if (out.length >= MAX_REVIEWS) break;
  }
  return out;
}

/** The profile's totals: every rating, not just the ones shown. */
export function parseBusinessUnit(json: unknown): { totalReviews: number | null; trustScore: number | null } {
  const b = (json ?? {}) as Record<string, unknown>;
  const total = num((b.numberOfReviews as Record<string, unknown> | undefined)?.total);
  const score = num((b.score as Record<string, unknown> | undefined)?.trustScore);
  return { totalReviews: total, trustScore: score };
}

async function getJson(url: string, apiKey: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { apikey: apiKey, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Trustpilot ${res.status} for ${new URL(url).pathname}`);
  return res.json();
}

let cached: { at: number; ttl: number; value: TrustpilotReviewSet | null } | null = null;
let inFlight: Promise<TrustpilotReviewSet | null> | null = null;

async function load(): Promise<TrustpilotReviewSet | null> {
  const apiKey = process.env.TRUSTPILOT_API_KEY?.trim();
  const { businessUnitId, profileUrl } = brand.trustpilot;
  if (!apiKey || !businessUnitId) return null;

  const base = `${API}/business-units/${encodeURIComponent(businessUnitId)}`;
  const [list, unit] = await Promise.all([
    getJson(`${base}/reviews?stars=4,5&perPage=20&orderBy=createdat.desc`, apiKey),
    // The totals are context, not the point: the cards still show without them.
    getJson(base, apiKey).catch(() => null),
  ]);
  const reviews = parseReviews(list, profileUrl);
  if (reviews.length === 0) return null;
  return { reviews, ...parseBusinessUnit(unit), profileUrl };
}

/**
 * The cards' data, cached in memory for an hour so a busy page does not
 * spend Trustpilot's rate limit. A failed call keeps the last good answer.
 */
export async function getTrustpilotReviews(): Promise<TrustpilotReviewSet | null> {
  const now = Date.now();
  if (cached && now - cached.at < cached.ttl) return cached.value;
  if (!inFlight) {
    inFlight = load()
      .then((value) => {
        cached = { at: Date.now(), ttl: CACHE_MS, value };
        return value;
      })
      .catch((err) => {
        console.warn("[trustpilot] reviews unavailable:", err instanceof Error ? err.message : err);
        const value = cached?.value ?? null;
        cached = { at: Date.now(), ttl: RETRY_MS, value };
        return value;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}
