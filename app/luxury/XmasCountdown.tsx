"use client";

import { useEffect, useState } from "react";

/**
 * Days, hours and minutes until the Christmas Sale's real end (the packs'
 * offer endsAt). Renders nothing until it has mounted, so the server's HTML
 * never holds a figure that is wrong by the time it is read, and nothing
 * once the end has passed.
 */
export function XmasCountdown({ endsAt, label }: { endsAt: string; label: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = Date.parse(endsAt);
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [endsAt]);
  if (left === null || left <= 0) return null;
  const days = Math.floor(left / 86_400_000);
  const hours = Math.floor((left % 86_400_000) / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  const parts: [number, string][] = [
    [days, days === 1 ? "day" : "days"],
    [hours, hours === 1 ? "hour" : "hours"],
    [minutes, minutes === 1 ? "minute" : "minutes"],
  ];
  return (
    <div className="lv-xmas-count" role="timer" aria-label={`${label}: ${days} days, ${hours} hours and ${minutes} minutes`}>
      <p className="lv-xmas-count__label">{label}</p>
      <ol aria-hidden="true">
        {parts.map(([n, unit]) => (
          <li key={unit}>
            <span className="lv-xmas-count__n">{String(n).padStart(2, "0")}</span>
            <span className="lv-xmas-count__unit">{unit}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
