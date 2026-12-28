import "server-only";
import { cache } from "react";
import { secretClient } from "@/lib/supabase/admin";

// 🔥 Popular badge (Rhema, 2026-12-28): honest social proof only.
// A room earns the badge from REAL room views in the last 7 days
// (analytics_events, event_type = 'room_view' — one per browser
// session per room, see components/public/track.tsx). Rules:
// - minimum 5 views in 7 days, so small numbers badge nothing;
// - at most 3 rooms badged at once (the top 3 by views);
// - available rooms only — marking happens in lib/public-data.ts,
//   and the card also refuses to show it on a taken room.
// analytics_events is owner-read-only under RLS, so this reads with
// the secret key on the server and only ever returns listing IDs.
// Any failure (no secret key, migration 024 not run) = no badges,
// never a broken page.
export const POPULAR_MIN_VIEWS = 5;
export const POPULAR_MAX_ROOMS = 3;
export const POPULAR_WINDOW_DAYS = 7;

export const popularListingIds = cache(async (): Promise<Set<string>> => {
  try {
    const since = new Date(Date.now() - POPULAR_WINDOW_DAYS * 86_400_000).toISOString();
    const { data, error } = await secretClient()
      .from("analytics_events")
      .select("listing_id")
      .eq("event_type", "room_view")
      .gte("created_at", since)
      .not("listing_id", "is", null)
      .limit(20000);
    if (error || !data) return new Set();
    const views = new Map<string, number>();
    for (const row of data as { listing_id: string | null }[]) {
      if (!row.listing_id) continue;
      views.set(row.listing_id, (views.get(row.listing_id) ?? 0) + 1);
    }
    return new Set(
      [...views.entries()]
        .filter(([, count]) => count >= POPULAR_MIN_VIEWS)
        .sort((a, b) => b[1] - a[1])
        .slice(0, POPULAR_MAX_ROOMS)
        .map(([id]) => id),
    );
  } catch {
    return new Set();
  }
});
