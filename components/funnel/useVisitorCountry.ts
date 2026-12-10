"use client";

import { useEffect, useState } from "react";

/**
 * The visitor's country code ("IE", "GB"), from /api/geo, or null until it
 * is known or when it cannot be. Asked once per tab and kept in
 * sessionStorage, so moving between pages costs nothing. Null on the server
 * and the first client render, so anything that depends on it appears after
 * hydration and never mismatches.
 */
const KEY = "visitor-country";
let pending: Promise<string | null> | null = null;

function lookup(): Promise<string | null> {
  try {
    const saved = sessionStorage.getItem(KEY);
    if (saved !== null) return Promise.resolve(saved || null);
  } catch {
    // Storage blocked: ask the server each page instead.
  }
  pending ??= fetch("/api/geo", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { country: null }))
    .then((body: { country?: unknown }) => {
      const country = typeof body.country === "string" ? body.country : null;
      try {
        sessionStorage.setItem(KEY, country ?? "");
      } catch {
        // As above.
      }
      return country;
    })
    .catch(() => null);
  return pending;
}

export function useVisitorCountry(): string | null {
  const [country, setCountry] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    lookup().then((c) => {
      if (live) setCountry(c);
    });
    return () => {
      live = false;
    };
  }, []);
  return country;
}
