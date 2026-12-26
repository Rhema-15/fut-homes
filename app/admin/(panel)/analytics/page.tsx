import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin-role";

export const instant = false;

export const metadata: Metadata = {
  title: "Analytics · FUT Homes admin",
  robots: { index: false },
};

type EventRow = {
  event_type: string;
  listing_id: string | null;
  path: string | null;
  referrer_host: string | null;
  created_at: string;
};

function pct(part: number, whole: number): string {
  if (!whole) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

function sourceLabel(host: string | null): string {
  if (!host) return "Direct / WhatsApp / typed link";
  if (host.includes("google")) return "Google";
  if (host.includes("instagram")) return "Instagram";
  if (host.includes("tiktok")) return "TikTok";
  if (host.includes("facebook") || host.includes("fb.")) return "Facebook";
  if (host.includes("whatsapp") || host.includes("wa.me")) return "WhatsApp";
  return host;
}

export default async function AnalyticsPage() {
  await connection();
  if ((await currentAdmin()).role !== "owner") redirect("/admin");
  const supabase = await createClient();

  const now = new Date().getTime();
  const day = 86_400_000;
  const since30 = new Date(now - 30 * day).toISOString();
  const since7 = now - 7 * day;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [eventsRes, paymentsRes, alertsRes, roommatesRes, itRes, listingsRes] =
    await Promise.all([
      supabase
        .from("analytics_events")
        .select("event_type, listing_id, path, referrer_host, created_at")
        .gte("created_at", since30)
        .order("created_at", { ascending: false })
        .limit(20000),
      supabase
        .from("payments")
        .select("kind, status, created_at, paid_at")
        .eq("kind", "inspection")
        // Live payments only (go-live 2026-12-24); test payments never count.
        .gte("created_at", "2026-12-24T00:00:00+01:00"),
      supabase.from("room_alerts").select("created_at").gte("created_at", since30),
      supabase
        .from("roommate_applications")
        .select("created_at")
        .gte("created_at", since30),
      supabase.from("it_applications").select("created_at").gte("created_at", since30),
      supabase.from("listings").select("id, title, price, status"),
    ]);

  const trackingReady = !eventsRes.error;
  const events = (eventsRes.data ?? []) as EventRow[];
  const in7 = (iso: string) => new Date(iso).getTime() >= since7;
  const today = (iso: string) => new Date(iso) >= todayStart;

  const pageViews = events.filter((e) => e.event_type === "page_view");
  const roomViews = events.filter((e) => e.event_type === "room_view");
  const waClicks = events.filter((e) => e.event_type === "whatsapp_click");

  const payments = paymentsRes.data ?? [];
  const inspStarted = payments.length;
  const inspPaid = payments.filter((p) => p.status === "paid").length;
  const inspStarted7 = payments.filter((p) => in7(p.created_at)).length;
  const inspPaid7 = payments.filter(
    (p) => p.status === "paid" && p.paid_at && in7(p.paid_at),
  ).length;

  const count7 = (rows: { created_at: string }[] | null) =>
    (rows ?? []).filter((r) => in7(r.created_at)).length;

  // Top rooms by views, with WhatsApp clicks beside them.
  const titleById = new Map(
    (listingsRes.data ?? []).map((l) => [l.id as string, l]),
  );
  const byRoom = new Map<string, { views: number; clicks: number }>();
  for (const e of roomViews) {
    if (!e.listing_id) continue;
    const row = byRoom.get(e.listing_id) ?? { views: 0, clicks: 0 };
    row.views += 1;
    byRoom.set(e.listing_id, row);
  }
  for (const e of waClicks) {
    if (!e.listing_id) continue;
    const row = byRoom.get(e.listing_id) ?? { views: 0, clicks: 0 };
    row.clicks += 1;
    byRoom.set(e.listing_id, row);
  }
  const topRooms = [...byRoom.entries()]
    .sort((a, b) => b[1].views - a[1].views)
    .slice(0, 10);

  const bySource = new Map<string, number>();
  for (const e of pageViews) {
    const label = sourceLabel(e.referrer_host);
    bySource.set(label, (bySource.get(label) ?? 0) + 1);
  }
  const sources = [...bySource.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  const byPath = new Map<string, number>();
  for (const e of pageViews) {
    const path = e.path ?? "/";
    byPath.set(path, (byPath.get(path) ?? 0) + 1);
  }
  const topPages = [...byPath.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  const cards = [
    {
      label: "Page views (today)",
      value: trackingReady ? pageViews.filter((e) => today(e.created_at)).length : "—",
    },
    {
      label: "Page views (7 days)",
      value: trackingReady ? pageViews.filter((e) => in7(e.created_at)).length : "—",
    },
    {
      label: "Room views (7 days)",
      value: trackingReady ? roomViews.filter((e) => in7(e.created_at)).length : "—",
    },
    {
      label: "WhatsApp clicks (7 days)",
      value: trackingReady ? waClicks.filter((e) => in7(e.created_at)).length : "—",
    },
    { label: "Inspections started (7 days)", value: inspStarted7 },
    { label: "Inspections paid (7 days)", value: inspPaid7 },
    { label: "Room alerts (7 days)", value: count7(alertsRes.data) },
    { label: "Roommate applications (7 days)", value: count7(roommatesRes.data) },
    { label: "IT applications (7 days)", value: count7(itRes.data) },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold">Analytics</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Last 30 days unless stated. Traffic counting started 26 December 2026 —
        earlier visits were not recorded, so early numbers will look small.
        Vercel Analytics (enabled the same night) holds visitor totals in Vercel.
      </p>

      {!trackingReady && (
        <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Room-view and WhatsApp-click tracking is not switched on yet. Run
          migration <b>024_analytics_events.sql</b> in Supabase (SQL Editor →
          paste → Run), then this page fills itself. Payment and application
          numbers below are already real.
        </p>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-lg border border-neutral-200 p-3">
            <dt className="text-xs text-neutral-500">{c.label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{c.value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">How students move (30 days)</h2>
        <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <li className="rounded-lg border border-neutral-200 p-3">
            <p className="text-xs text-neutral-500">Room views</p>
            <p className="mt-1 text-2xl font-semibold">
              {trackingReady ? roomViews.length : "—"}
            </p>
          </li>
          <li className="rounded-lg border border-neutral-200 p-3">
            <p className="text-xs text-neutral-500">
              WhatsApp clicks ({pct(waClicks.length, roomViews.length)} of views)
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {trackingReady ? waClicks.length : "—"}
            </p>
          </li>
          <li className="rounded-lg border border-neutral-200 p-3">
            <p className="text-xs text-neutral-500">
              Inspections paid ({pct(inspPaid, inspStarted)} of started, since go-live)
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {inspPaid} <span className="text-sm font-normal text-neutral-500">of {inspStarted} started</span>
            </p>
          </li>
        </ol>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Top rooms viewed (30 days)</h2>
        {topRooms.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">
            No room views recorded yet. They appear here once tracking is on and
            students open room pages.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
            {topRooms.map(([id, row]) => {
              const listing = titleById.get(id);
              return (
                <li key={id} className="flex items-center gap-3 p-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {listing?.title ?? "Room (removed)"}
                    </span>
                    <span className="text-neutral-500">
                      {listing ? `₦${Number(listing.price).toLocaleString("en-NG")} · ${listing.status}` : id.slice(0, 8)}
                    </span>
                  </span>
                  <span className="text-right">
                    <b>{row.views}</b> views
                    <span className="block text-neutral-500">{row.clicks} WhatsApp clicks</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">Where traffic comes from</h2>
          {sources.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">No page views recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
              {sources.map(([label, count]) => (
                <li key={label} className="flex justify-between p-3 text-sm">
                  <span>{label}</span>
                  <b>{count}</b>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-neutral-500">
            WhatsApp and typed links usually show as “Direct”, because WhatsApp
            does not tell websites where the tap came from.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Top pages</h2>
          {topPages.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">No page views recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
              {topPages.map(([path, count]) => (
                <li key={path} className="flex justify-between gap-3 p-3 text-sm">
                  <span className="truncate">{path}</span>
                  <b>{count}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
