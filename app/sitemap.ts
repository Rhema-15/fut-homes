import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

const BASE = "https://fut-homes.name.ng";

// Public pages, plus one entry per published room. Room lookup is
// best-effort: if Supabase is unreachable (or env vars are dummies, as
// in CI), the sitemap still returns the static pages instead of
// failing the build/request.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/rooms`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/how-it-works`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/for-agents`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/refunds`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/it-rooms`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE}/request`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/roommates`, changeFrequency: "weekly", priority: 0.7 },
    // Location searches students type into Google.
    ...["gk", "bosso", "dama", "gidan_mangoro", "gidan_painti"].map((loc) => ({
      url: `${BASE}/rooms?location=${loc}`,
      changeFrequency: "daily" as const,
      priority: 0.85,
    })),
  ];

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return pages;
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // RLS only exposes published listings of active agents to anon.
    const { data, error } = await supabase
      .from("listings")
      .select("id, created_at")
      .eq("is_published", true)
      .eq("status", "available")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error || !data) return pages;
    for (const room of data as { id: string; created_at: string }[]) {
      pages.push({
        url: `${BASE}/rooms/${room.id}`,
        lastModified: room.created_at,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch {
    // Keep the static pages; a sitemap without rooms beats no sitemap.
  }
  return pages;
}
