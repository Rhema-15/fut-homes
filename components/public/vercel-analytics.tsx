"use client";

import { Analytics } from "@vercel/analytics/next";
import { useSyncExternalStore } from "react";
import { applyNoAnalyticsParam } from "@/lib/no-analytics";

const noopSubscribe = () => () => {};

// Vercel Analytics, minus Rhema's own browsers. Server snapshot says
// "excluded" so nothing renders until the browser flag is checked —
// an excluded browser never sends a page view, not even the first.
// Students get it right after hydration, as before.
export function VercelAnalytics() {
  const excluded = useSyncExternalStore(
    noopSubscribe,
    () => applyNoAnalyticsParam(),
    () => true,
  );

  if (excluded) return null;
  return <Analytics />;
}
