"use client";

import { useEffect } from "react";
import { setAnalyticsExcluded } from "@/lib/no-analytics";

// Rendered only inside the admin panel layout, which only signed-in
// admins (owner or sub-admin) can reach. Marks this browser as
// do-not-count so Rhema's own public-site visits stop inflating
// analytics. The flag persists after logout; ?noanalytics=0 clears it.
export function NoAnalyticsFlag() {
  useEffect(() => {
    setAnalyticsExcluded(true);
  }, []);
  return null;
}
