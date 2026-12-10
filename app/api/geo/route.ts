import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// The visitor's country, as Cloudflare sees their IP (the CF-IPCountry
// header it adds to every proxied request; Caddy passes it through). The
// storefront is a static prerender with no middleware, so the few things that
// depend on where a visitor is (IrelandDeliveryNotice) ask for it here, from
// the browser, after the page has loaded.
//
// Never cached: the answer is per visitor. Returns { country: null } when the
// header is missing or unusable ("XX" unknown, "T1" Tor), which shows nothing.
// GEO_COUNTRY_OVERRIDE stands in for the header outside production, so the
// notice can be seen locally (GEO_COUNTRY_OVERRIDE=IE npm run dev).
export async function GET(req: Request) {
  const raw =
    req.headers.get("cf-ipcountry") ??
    (process.env.NODE_ENV !== "production" ? process.env.GEO_COUNTRY_OVERRIDE : undefined) ??
    "";
  const code = raw.trim().toUpperCase();
  const country = /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : null;
  return NextResponse.json({ country }, { headers: { "Cache-Control": "private, no-store" } });
}
