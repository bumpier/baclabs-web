"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The fold at the foot of /admin/finance. Its contents are only put on the
 * page once it has been opened: the charts measure their own width, and
 * inside a closed <details> there is none to measure.
 */
export function MoreDetail({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  const [opened, setOpened] = useState(false);
  const fold = useRef<HTMLDetailsElement>(null);
  // Opened while the page was still loading: nothing was listening for it yet.
  useEffect(() => {
    if (fold.current?.open) setOpened(true);
  }, []);
  return (
    <details ref={fold} className="mt-10" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="card cursor-pointer p-5 font-display text-lg font-medium text-brand-deep">
        {title} <span className="ml-1 font-sans text-sm font-normal text-ink-soft">{hint}</span>
      </summary>
      {opened && children}
    </details>
  );
}
