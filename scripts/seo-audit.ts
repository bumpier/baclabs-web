/**
 * SEO regression audit. Run with `npm run seo:audit` after `npm run build`.
 *
 * It starts the production build on a spare port, crawls it the way a search
 * engine would (robots.txt, sitemap.xml, then every internal link it finds)
 * and checks the HTML that is actually served: not the source, the output.
 * Exits non-zero on any error, so it can gate a deploy.
 *
 *   npm run seo:audit                         audit the local build
 *   npm run seo:audit -- --url http://host    audit a server already running
 *   npm run seo:audit -- --strict             warnings fail too
 *   npm run seo:audit -- --json report.json   also write the findings as JSON
 *
 * What it holds the site to:
 *
 *   crawl      robots.txt and sitemap.xml answer; every sitemap URL is a 200,
 *              indexable, allowed by robots.txt, self-canonical and linked
 *              from at least one other page; no internal link is broken or
 *              redirected; an unknown URL is a real 404; the admin area and
 *              the other brands' routes stay out of this host's index.
 *   pages      one title, description, canonical, h1 and viewport each; no
 *              two indexable pages share a title or a description; headings
 *              do not skip a level; images carry alt text and dimensions;
 *              Open Graph and Twitter tags are present and the share image
 *              loads.
 *   data       every JSON-LD block parses; Product, Offer, BreadcrumbList
 *              and FAQPage carry what Google requires; FAQ questions are
 *              visible on the page; the Merchant Center feed lists the same
 *              price as the page each item links to.
 *   rules      titles, descriptions and structured data carry no medical
 *              framing, no named or quantified preservative and no price
 *              superlative (lib/content-rules.ts). These reach Google and
 *              the ad platforms verbatim.
 *   speed      the product photo on the home and pack pages, the largest
 *              thing a phone paints, is not lazy-loaded.
 *
 * No dependencies: Node's fetch and a few regular expressions over markup
 * this app generates itself. It is not a general-purpose HTML parser.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { MEDICAL_RULES, PRESERVATIVE_RULES, PRICE_SUPERLATIVE_RULES, normalise } from "@/lib/content-rules";

// ── Limits ────────────────────────────────────────────────────────
// Past these Google truncates the title or rewrites the description. They
// are warnings: a long title is a judgement call, a missing one is not.
const TITLE_MAX = 70;
const TITLE_MIN = 15;
const DESCRIPTION_MAX = 160;
const DESCRIPTION_MIN = 70;
/** Raw HTML, before compression. The home page is about 390 KB. */
const HTML_WARN_BYTES = 480 * 1024;
/** Paths that must never be indexable on this host. */
const PRIVATE_PATHS = ["/admin/login"];
/** The other brands' route folders. A 200 here would publish them on BacLab's domain. */
const FOREIGN_BRAND_PATHS = ["/beauty", "/gym", "/luxury", "/wholesale"];
/** Never crawled: actions, private areas and build assets. */
const SKIP = /^\/(admin|api|cart|checkout|dashboard|order-confirmation|auth|dev|_next)(\/|$)/;
const ASSET = /\.(png|jpe?g|webp|avif|gif|svg|ico|xml|txt|pdf|webmanifest|css|js|woff2?)$/i;

// ── Arguments ─────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const STRICT = flag("--strict");
const JSON_OUT = option("--json");
const GIVEN_URL = option("--url")?.replace(/\/$/, "");

// ── Findings ──────────────────────────────────────────────────────
type Level = "error" | "warn";
interface Finding {
  level: Level;
  page: string;
  check: string;
  detail: string;
}
const findings: Finding[] = [];
const error = (page: string, check: string, detail = "") => findings.push({ level: "error", page, check, detail });
const warn = (page: string, check: string, detail = "") => findings.push({ level: "warn", page, check, detail });

// ── HTTP ──────────────────────────────────────────────────────────
let base = "";

interface Response_ {
  status: number;
  headers: Headers;
  body: string;
}

async function get(pathOrUrl: string): Promise<Response_> {
  const url = pathOrUrl.startsWith("http") ? pathOrUrl : `${base}${pathOrUrl}`;
  try {
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "user-agent": "baclab-seo-audit", accept: "text/html,application/xml,*/*" },
    });
    return { status: res.status, headers: res.headers, body: await res.text() };
  } catch (e) {
    return { status: 0, headers: new Headers(), body: String(e) };
  }
}

// ── Markup helpers ────────────────────────────────────────────────
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  middot: "·",
  times: "×",
  pound: "£",
  ndash: "–",
  mdash: "—",
};

function decode(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name] ?? m);
}

/** Tags out, entities decoded, whitespace collapsed. */
function text(html: string): string {
  return decode(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return m ? decode(m[1] ?? m[2] ?? "") : undefined;
}

function metaContent(html: string, key: "name" | "property", value: string): string | undefined {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (attr(m[0], key) === value) return attr(m[0], "content");
  }
  return undefined;
}

/** What a reader sees: the document without scripts, styles and templates. */
function visibleBody(html: string): string {
  return html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, "");
}

interface Page {
  path: string;
  html: string;
  body: string;
  title?: string;
  description?: string;
  canonical?: string;
  robots?: string;
  indexable: boolean;
  jsonLd: unknown[];
  links: { href: string; text: string }[];
}

function parsePage(pagePath: string, res: Response_): Page {
  const html = res.body;
  const body = visibleBody(html);
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  let canonical: string | undefined;
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    if (attr(m[0], "rel") === "canonical") canonical = attr(m[0], "href");
  }
  const robots = metaContent(html, "name", "robots");
  const header = res.headers.get("x-robots-tag") ?? "";

  const jsonLd: unknown[] = [];
  for (const m of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      jsonLd.push(JSON.parse(m[1]));
    } catch (e) {
      error(pagePath, "JSON-LD does not parse", String(e).slice(0, 120));
    }
  }

  const links: Page["links"] = [];
  for (const m of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const tag = `<a${m[1]}>`;
    const href = attr(tag, "href");
    if (!href) continue;
    const label = text(m[2]) || attr(tag, "aria-label") || (/<(img|svg)\b/i.test(m[2]) ? "[image]" : "");
    links.push({ href, text: label });
  }

  return {
    path: pagePath,
    html,
    body,
    title: titleMatch ? decode(titleMatch[1].trim()) : undefined,
    description: metaContent(html, "name", "description"),
    canonical,
    robots,
    indexable: !/noindex/i.test(robots ?? "") && !/noindex/i.test(header),
    jsonLd,
    links,
  };
}

/** Every node in a JSON-LD tree that has an @type. */
function nodes(value: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(value)) value.forEach((v) => nodes(v, out));
  else if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if ("@type" in o) out.push(o);
    Object.values(o).forEach((v) => nodes(v, out));
  }
  return out;
}

const isType = (n: Record<string, unknown>, type: string) =>
  n["@type"] === type || (Array.isArray(n["@type"]) && (n["@type"] as unknown[]).includes(type));

/** Every string in a JSON-LD tree, for the content rules. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

// ── Checks ────────────────────────────────────────────────────────
const MACHINE_RULES = [...MEDICAL_RULES, ...PRESERVATIVE_RULES, ...PRICE_SUPERLATIVE_RULES];

function checkRules(page: string, where: string, value: string) {
  const scanned = normalise(value);
  for (const rule of MACHINE_RULES) {
    const m = rule.re.exec(scanned);
    if (m) error(page, `${where} breaks a content rule`, `"${m[0]}": ${rule.why}`);
  }
}

function checkPage(p: Page, origin: string) {
  const { path: at, html, body } = p;
  const expected = `${origin}${at === "/" ? "" : at}`;

  if (!/<html\b[^>]*\slang="[a-z]{2}(-[A-Za-z]{2})?"/.test(html)) error(at, "no lang on <html>");
  if (!metaContent(html, "name", "viewport")) error(at, "no viewport meta tag");

  // Title and description.
  if (!p.title) error(at, "no <title>");
  else {
    if (p.title.length > TITLE_MAX) warn(at, "title is long", `${p.title.length} characters: ${p.title}`);
    if (p.title.length < TITLE_MIN) warn(at, "title is short", `${p.title.length} characters: ${p.title}`);
    checkRules(at, "title", p.title);
  }
  if (!p.description) error(at, "no meta description");
  else {
    if (p.description.length > DESCRIPTION_MAX)
      warn(at, "description is long", `${p.description.length} characters`);
    if (p.description.length < DESCRIPTION_MIN)
      warn(at, "description is short", `${p.description.length} characters`);
    checkRules(at, "description", p.description);
  }

  // Canonical: absolute, on the canonical origin, and this page's own URL.
  if (!p.canonical) error(at, "no canonical link");
  else if (p.canonical.replace(/\/$/, "") !== expected.replace(/\/$/, ""))
    error(at, "canonical is not this page", `${p.canonical} (expected ${expected})`);

  // Headings.
  const headings = [...body.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => ({
    level: Number(m[1]),
    text: text(m[2]),
  }));
  const h1 = headings.filter((h) => h.level === 1);
  if (h1.length !== 1) error(at, `${h1.length} h1 elements`, h1.map((h) => h.text).join(" | "));
  else if (!h1[0].text) error(at, "h1 is empty");
  let previous = 0;
  for (const h of headings) {
    if (previous && h.level > previous + 1)
      warn(at, "heading skips a level", `h${previous} to h${h.level}: ${h.text.slice(0, 60)}`);
    previous = h.level;
  }

  // Images.
  for (const m of body.matchAll(/<img\b[^>]*>/gi)) {
    const src = attr(m[0], "src") ?? "";
    if (attr(m[0], "alt") === undefined) error(at, "image without an alt attribute", src.slice(0, 80));
    if (!attr(m[0], "width") || !attr(m[0], "height")) warn(at, "image without width and height", src.slice(0, 80));
  }

  // Sharing tags.
  for (const tag of ["og:title", "og:description", "og:url", "og:image"]) {
    if (!metaContent(html, "property", tag)) error(at, `no ${tag}`);
  }
  if (!metaContent(html, "name", "twitter:card")) warn(at, "no twitter:card");
  const ogUrl = metaContent(html, "property", "og:url");
  if (ogUrl && ogUrl.replace(/\/$/, "") !== expected.replace(/\/$/, ""))
    error(at, "og:url is not this page", ogUrl);

  // Nothing loaded over plain http.
  const insecure = /(?:src|href)="(http:\/\/(?!www\.w3\.org)[^"]+)"/i.exec(body);
  if (insecure) error(at, "resource or link over http", insecure[1]);

  const bytes = Buffer.byteLength(html);
  if (bytes > HTML_WARN_BYTES) warn(at, "HTML is heavy", `${Math.round(bytes / 1024)} KB before compression`);

  // Links a reader or a crawler cannot name.
  for (const l of p.links) {
    if (!l.text) warn(at, "link with no text", l.href);
  }

  checkStructuredData(p, origin);

  // The product photo is the largest paint on a phone: never lazy.
  if (at === "/" || at.startsWith("/products/")) {
    const main = /<main\b[\s\S]*<\/main>/i.exec(body)?.[0] ?? body;
    const photo = [...main.matchAll(/<img\b[^>]*>/gi)].find((m) => /_next\/image/.test(attr(m[0], "src") ?? ""));
    if (photo && attr(photo[0], "loading") === "lazy")
      error(at, "product photo is lazy-loaded", "it is the LCP element: give it `priority`");
  }
}

function checkStructuredData(p: Page, origin: string) {
  const at = p.path;
  const all = nodes(p.jsonLd);
  strings(p.jsonLd).forEach((s) => checkRules(at, "structured data", s));
  const today = new Date().toISOString().slice(0, 10);

  for (const n of all) {
    if (isType(n, "Product")) {
      for (const key of ["name", "image", "description", "offers"]) {
        if (!n[key]) error(at, `Product without ${key}`);
      }
      if (n.aggregateRating && !n.review) warn(at, "Product has a rating but no review");
    }
    if (isType(n, "Offer") && n.price !== undefined) {
      if (!/^\d+(\.\d{2})?$/.test(String(n.price))) error(at, "Offer price is not a plain number", String(n.price));
      // A free tool's Offer (the calculator's) is a price of 0 and no more.
      if (Number(n.price) > 0) {
        for (const key of ["priceCurrency", "availability", "url"]) {
          if (!n[key]) error(at, `Offer without ${key}`);
        }
        if (typeof n.priceValidUntil === "string" && n.priceValidUntil < today)
          error(at, "Offer priceValidUntil is in the past", n.priceValidUntil);
        if (!n.validFrom) warn(at, "Offer without validFrom");
        if (!n.shippingDetails) warn(at, "Offer without shippingDetails");
        if (!n.hasMerchantReturnPolicy) warn(at, "Offer without hasMerchantReturnPolicy");
      }
    }
    if (isType(n, "AggregateOffer")) {
      for (const key of ["lowPrice", "priceCurrency", "offerCount"]) {
        if (!n[key]) error(at, `AggregateOffer without ${key}`);
      }
    }
    if (isType(n, "MerchantReturnPolicy")) {
      // ReturnShippingFees means a fee the merchant charges, and Google then
      // requires its amount.
      if (String(n.returnFees).endsWith("/ReturnShippingFees") && !n.returnShippingFeesAmount)
        error(at, "return policy charges a fee but states no returnShippingFeesAmount");
    }
    if (isType(n, "BreadcrumbList")) {
      const items = Array.isArray(n.itemListElement) ? (n.itemListElement as Record<string, unknown>[]) : [];
      if (items.length < 2) error(at, "BreadcrumbList with fewer than two items");
      items.forEach((item, i) => {
        if (!item.name) error(at, "breadcrumb item without a name", `position ${i + 1}`);
        if (typeof item.item !== "string" || !item.item.startsWith(origin))
          error(at, "breadcrumb item is not a URL on this site", String(item.item));
      });
    }
    if (isType(n, "FAQPage")) {
      const seen = text(p.body);
      const questions = Array.isArray(n.mainEntity) ? (n.mainEntity as Record<string, unknown>[]) : [];
      if (questions.length === 0) error(at, "FAQPage with no questions");
      for (const q of questions) {
        const name = String(q.name ?? "");
        const answer = (q.acceptedAnswer as Record<string, unknown> | undefined)?.text;
        if (!name || !answer) error(at, "FAQ question without a name or an answer", name);
        // Google only honours FAQ markup for questions the page shows.
        else if (!seen.includes(name.replace(/\s+/g, " ").trim()))
          error(at, "FAQ question is in structured data but not on the page", name);
      }
    }
  }
}

// ── Server ────────────────────────────────────────────────────────
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.on("error", reject);
    s.listen(0, () => {
      const address = s.address();
      const port = typeof address === "object" && address ? address.port : 0;
      s.close(() => resolve(port));
    });
  });
}

async function startServer(): Promise<ChildProcess> {
  if (!existsSync(path.join(process.cwd(), ".next", "BUILD_ID"))) {
    console.error("No production build found. Run `npm run build` first, or pass --url.");
    process.exit(2);
  }
  const port = await freePort();
  base = `http://localhost:${port}`;
  const bin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [bin, "start", "-p", String(port)], {
    stdio: ["ignore", "ignore", "inherit"],
    env: process.env,
  });
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (child.exitCode !== null) break;
    if ((await get("/robots.txt")).status === 200) return child;
  }
  child.kill();
  console.error("The production server did not start.");
  process.exit(2);
}

// ── The audit ─────────────────────────────────────────────────────
async function audit() {
  // robots.txt
  const robots = await get("/robots.txt");
  if (robots.status !== 200) error("/robots.txt", `answers ${robots.status}`);
  if (!/^sitemap:\s*\S+/im.test(robots.body)) error("/robots.txt", "names no sitemap");
  // The rules for every crawler: the `*` group.
  const star = /user-agent:\s*\*\s*\n([\s\S]*?)(?:\n\s*\n|$)/i.exec(robots.body)?.[1] ?? "";
  const disallowed = [...star.matchAll(/^disallow:\s*(\S+)/gim)].map((m) => m[1]);
  if (disallowed.includes("/")) error("/robots.txt", "blocks the whole site");

  // sitemap.xml
  const sitemap = await get("/sitemap.xml");
  if (sitemap.status !== 200) error("/sitemap.xml", `answers ${sitemap.status}`);
  const locs = [...sitemap.body.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decode(m[1]));
  if (locs.length === 0) {
    error("/sitemap.xml", "lists no URLs");
    return { origin: "", pages: 0, sitemap: 0 };
  }
  const origin = new URL(locs[0]).origin;
  if (!origin.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(origin))
    error("/sitemap.xml", "canonical origin is not https", origin);
  const sitemapPaths: string[] = [];
  for (const loc of locs) {
    if (!loc.startsWith(origin)) {
      error("/sitemap.xml", "URL on another origin", loc);
      continue;
    }
    const p = loc.slice(origin.length) || "/";
    if (sitemapPaths.includes(p)) error("/sitemap.xml", "URL listed twice", p);
    else sitemapPaths.push(p);
    if (disallowed.some((d) => p.startsWith(d))) error(p, "in the sitemap but disallowed by robots.txt");
  }
  for (const m of sitemap.body.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
    if (m[1].slice(0, 10) > new Date().toISOString().slice(0, 10))
      error("/sitemap.xml", "lastmod is in the future", m[1]);
  }

  // Crawl: the sitemap first, then whatever the pages link to.
  const pages = new Map<string, Page>();
  const statuses = new Map<string, number>();
  const inbound = new Map<string, Set<string>>();
  const queue = [...sitemapPaths];
  while (queue.length > 0) {
    const at = queue.shift() as string;
    if (statuses.has(at)) continue;
    const res = await get(at);
    statuses.set(at, res.status);
    if (res.status !== 200 || !/<html\b/i.test(res.body.slice(0, 2000))) continue;
    const page = parsePage(at, res);
    pages.set(at, page);
    for (const l of page.links) {
      if (/^(mailto:|tel:|#)/.test(l.href)) continue;
      const url = new URL(l.href, `${origin}${at}`);
      if (url.origin !== origin) continue;
      const target = url.pathname + url.search;
      const bare = url.pathname;
      if (SKIP.test(bare) || ASSET.test(bare)) continue;
      if (bare !== at) {
        if (!inbound.has(bare)) inbound.set(bare, new Set());
        (inbound.get(bare) as Set<string>).add(at);
      }
      if (!statuses.has(target)) queue.push(target);
    }
  }

  // Sitemap URLs: reachable, indexable, linked.
  for (const p of sitemapPaths) {
    const status = statuses.get(p);
    if (status !== 200) {
      error(p, `in the sitemap but answers ${status}`);
      continue;
    }
    const page = pages.get(p);
    if (page && !page.indexable) error(p, "in the sitemap but marked noindex");
    if (p !== "/" && !inbound.get(p)?.size) error(p, "in the sitemap but no page links to it");
  }

  // Everything the crawl reached.
  for (const [at, status] of statuses) {
    const from = [...(inbound.get(at.split("?")[0]) ?? [])].slice(0, 3).join(", ");
    if (status >= 300 && status < 400) warn(at, `internal link redirects (${status})`, `linked from ${from}`);
    else if (status !== 200) error(at, `internal link answers ${status}`, `linked from ${from}`);
  }

  const titles = new Map<string, string[]>();
  const descriptions = new Map<string, string[]>();
  for (const page of pages.values()) {
    // A URL with a query string is checked for one thing: that it points
    // back at the clean URL.
    if (page.path.includes("?")) {
      const clean = `${origin}${page.path.split("?")[0]}`;
      if (page.canonical?.replace(/\/$/, "") !== clean.replace(/\/$/, ""))
        error(page.path, "query-string URL does not canonicalise to the clean URL", String(page.canonical));
      continue;
    }
    if (!page.indexable) continue;
    checkPage(page, origin);
    if (!sitemapPaths.includes(page.path)) warn(page.path, "indexable but not in the sitemap");
    if (page.title) titles.set(page.title, [...(titles.get(page.title) ?? []), page.path]);
    if (page.description)
      descriptions.set(page.description, [...(descriptions.get(page.description) ?? []), page.path]);
  }
  for (const [title, at] of titles) if (at.length > 1) error(at.join(", "), "pages share a title", title);
  for (const [, at] of descriptions) if (at.length > 1) error(at.join(", "), "pages share a meta description");

  // The share image every page names.
  const shareImages = new Set<string>();
  for (const page of pages.values()) {
    const image = metaContent(page.html, "property", "og:image");
    if (image) shareImages.add(image.split("?")[0]);
  }
  for (const image of shareImages) {
    if (!image.startsWith(origin)) {
      error(image, "og:image is not an absolute URL on this site");
      continue;
    }
    const res = await get(image.slice(origin.length));
    if (res.status !== 200 || !(res.headers.get("content-type") ?? "").startsWith("image/"))
      error(image, "og:image does not load as an image", `status ${res.status}`);
  }

  // A URL nothing matches is a real 404, and says so to crawlers.
  const missing = await get("/seo-audit-no-such-page");
  if (missing.status !== 404) error("/seo-audit-no-such-page", `an unknown URL answers ${missing.status}, not 404`);

  // Query strings never make a second indexable copy.
  const tagged = await get("/?utm_source=seo-audit");
  if (tagged.status === 200) {
    const p = parsePage("/?utm_source=seo-audit", tagged);
    if (p.canonical?.replace(/\/$/, "") !== origin) error("/?utm_source=…", "tagged URL does not canonicalise to the home page", String(p.canonical));
  }

  // Private and foreign routes.
  for (const at of PRIVATE_PATHS) {
    const res = await get(at);
    if (res.status === 200 && parsePage(at, res).indexable) error(at, "private page is indexable");
  }
  for (const at of FOREIGN_BRAND_PATHS) {
    const res = await get(at);
    if (res.status === 200) error(at, "another brand's route answers on this host");
  }

  // The Merchant Center feed against the pages it links to.
  const feed = await get("/feeds/google.xml");
  if (feed.status !== 200) warn("/feeds/google.xml", `answers ${feed.status}`);
  else {
    for (const m of feed.body.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const link = /<g:link>([^<]+)<\/g:link>/.exec(m[1])?.[1] ?? /<link>([^<]+)<\/link>/.exec(m[1])?.[1] ?? "";
      const price = /<g:price>([\d.]+)/.exec(m[1])?.[1];
      const at = decode(link).replace(origin, "") || "/";
      const page = pages.get(at);
      if (!page) {
        error("/feeds/google.xml", "item links to a page the crawl did not find", link);
        continue;
      }
      const offer = nodes(page.jsonLd).find((n) => isType(n, "Offer") && Number(n.price) > 0);
      if (!offer) error(at, "feed item's landing page has no Offer");
      else if (Number(offer.price) !== Number(price))
        error(at, "feed price differs from the page's structured data", `feed ${price}, page ${offer.price}`);
    }
  }

  const llms = await get("/llms.txt");
  if (llms.status !== 200) warn("/llms.txt", `answers ${llms.status}`);

  return { origin, pages: pages.size, sitemap: sitemapPaths.length };
}

async function main() {
  let server: ChildProcess | undefined;
  if (GIVEN_URL) base = GIVEN_URL;
  else server = await startServer();

  let summary = { origin: "", pages: 0, sitemap: 0 };
  try {
    summary = await audit();
  } finally {
    server?.kill();
  }

  const errors = findings.filter((f) => f.level === "error");
  const warnings = findings.filter((f) => f.level === "warn");
  for (const group of [errors, warnings]) {
    for (const f of group) {
      const mark = f.level === "error" ? "✗" : "!";
      console.log(`  ${mark} ${f.page}: ${f.check}${f.detail ? ` — ${f.detail}` : ""}`);
    }
  }
  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ ...summary, findings }, null, 2));

  console.log(
    `\nSEO audit of ${base} (canonical origin ${summary.origin}): ${summary.pages} pages crawled, ` +
      `${summary.sitemap} in the sitemap, ${errors.length} error(s), ${warnings.length} warning(s).`
  );
  if (errors.length > 0 || (STRICT && warnings.length > 0)) process.exit(1);
  console.log("SEO audit passed.");
}

main();
