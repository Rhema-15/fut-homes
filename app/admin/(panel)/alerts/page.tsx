import type { Metadata } from "next";
import { connection } from "next/server";
import { whatsappLink } from "@/lib/contact";
import { LOCATIONS, isLocation } from "@/lib/locations";
import { formatWhatsapp } from "@/lib/options";
import { alertWantLabel, type RoomAlert } from "@/lib/room-alerts";
import { createClient } from "@/lib/supabase/server";
import { setAlertActive } from "./actions";

export const instant = false;

export const metadata: Metadata = {
  title: "Room alerts · FUT Homes admin",
  robots: { index: false },
};

// Lodge seekers waiting for a room. Matching seekers are emailed
// automatically when a room is published; the WhatsApp button is for
// a personal follow-up.
export default async function AlertsPage() {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("room_alerts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Room alerts</h1>
        <p className="rounded-md bg-amber-50 p-3 text-sm">
          Room alerts aren&apos;t set up in the database yet. Run{" "}
          <strong>supabase/migrations/021_room_alerts.sql</strong> in Supabase (SQL Editor → New
          query → paste → Run), then reload. The form on the site shows a WhatsApp fallback until
          then.
        </p>
      </div>
    );
  }

  const all = (data ?? []) as RoomAlert[];
  const active = all.filter((a) => a.active);
  const byLocation = new Map<string, number>();
  for (const a of active) {
    const key = isLocation(a.location) ? LOCATIONS[a.location].label : "Anywhere";
    byLocation.set(key, (byLocation.get(key) ?? 0) + 1);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Room alerts</h1>
        <p className="text-sm text-neutral-600">
          {active.length} waiting · {all.length - active.length} stopped
          {byLocation.size > 0 &&
            " · " +
              Array.from(byLocation.entries())
                .map(([k, n]) => `${k}: ${n}`)
                .join(" · ")}
        </p>
        <p className="mt-1 text-sm text-neutral-600">
          When you publish a room, matching seekers get an email with the room link automatically.
        </p>
      </div>

      {all.length === 0 ? (
        <p className="rounded-md bg-neutral-50 p-3 text-sm">
          Nobody yet. The form is on the home page and the rooms page: “Not seeing your room? Tell
          us what you want.”
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {all.map((a) => {
            const first = a.name?.trim().split(/\s+/)[0] ?? "there";
            const message = `Hi ${first}, FUT Homes here. A room matching what you asked for (${alertWantLabel(a)}) just listed. Have a look and tell me if you want an inspection: fut-homes.name.ng/rooms`;
            return (
              <li
                key={a.id}
                className={`flex flex-col gap-1 rounded-lg border border-neutral-200 bg-white p-3 ${a.active ? "" : "opacity-60"}`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{a.name ?? "No name"}</span>
                  <span className="text-sm font-medium text-violet-700">{alertWantLabel(a)}</span>
                  {!a.active && (
                    <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-semibold">Stopped</span>
                  )}
                </div>
                <p className="text-sm text-neutral-600">
                  {a.email}
                  {a.whatsapp ? ` · ${formatWhatsapp(a.whatsapp)}` : ""} · since{" "}
                  {new Date(a.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                  {a.last_notified_at
                    ? ` · last alerted ${new Date(a.last_notified_at).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}`
                    : " · not alerted yet"}
                </p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {a.whatsapp && (
                    <a
                      href={whatsappLink(a.whatsapp, message)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-9 items-center rounded-md bg-green-700 px-3 text-sm font-semibold text-white"
                    >
                      WhatsApp: new room
                    </a>
                  )}
                  <form action={setAlertActive.bind(null, a.id, !a.active)}>
                    <button
                      type="submit"
                      className="flex min-h-9 items-center rounded-md border border-neutral-300 px-3 text-sm font-semibold"
                    >
                      {a.active ? "Stop alerts" : "Reactivate"}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
