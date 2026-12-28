"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { analyticsExcluded, applyNoAnalyticsParam } from "@/lib/no-analytics";

function send(event: string, listingId?: string) {
  // Rhema's own browsers are never counted (see lib/no-analytics.ts).
  if (analyticsExcluded()) return;
  try {
    const payload = JSON.stringify({
      event,
      listingId,
      path: window.location.pathname,
      referrer: document.referrer || undefined,
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/track", new Blob([payload], { type: "application/json" }));
    } else {
      void fetch("/api/track", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
        keepalive: true,
      });
    }
  } catch {
    // Never let analytics break the page.
  }
}

// One page view per route change. Admin pages are not counted.
export function TrackPageView() {
  const pathname = usePathname();
  useEffect(() => {
    // ?noanalytics=1|0 activates/clears owner-exclusion on this browser.
    if (applyNoAnalyticsParam()) return;
    if (!pathname || pathname.startsWith("/admin")) return;
    send("page_view");
  }, [pathname]);
  return null;
}

// Room view (once per browser session per room) + WhatsApp click
// on any link marked data-track-whatsapp on the room page.
export function TrackRoom({ listingId }: { listingId: string }) {
  useEffect(() => {
    const key = `fh-viewed-${listingId}`;
    try {
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        send("room_view", listingId);
      }
    } catch {
      send("room_view", listingId);
    }
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-track-whatsapp]")) send("whatsapp_click", listingId);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [listingId]);
  return null;
}
