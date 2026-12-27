import { CHECK_AFTER_DAYS, HIDE_AFTER_DAYS } from "@/lib/public-data";
import { connection } from "next/server";
import { whatsappLink } from "@/lib/contact";
import { type RoomType, formatNaira, listingCode } from "@/lib/options";
import { availabilityMessage } from "@/lib/availability-message";
import { createClient } from "@/lib/supabase/server";
import { confirmListing, setListingStatus } from "@/app/admin/(panel)/listings/actions";

type Row = {
  id: string;
  title: string;
  room_type: RoomType;
  area: string | null;
  price: number;
  confirmed_at: string;
  agents: { name: string; whatsapp: string } | null;
};

function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function daysSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

// Rooms nobody has confirmed for a week. One tap asks the agent on
// WhatsApp; then Still available or Taken.
export default async function NeedsChecking() {
  await connection();
  const supabase = await createClient();
  const cutoff = isoDaysAgo(CHECK_AFTER_DAYS);
  const { data, error } = await supabase
    .from("listings")
    .select("id, title, room_type, area, price, confirmed_at, agents(name, whatsapp)")
    .eq("status", "available")
    .eq("is_published", true)
    .lt("confirmed_at", cutoff)
    .order("confirmed_at", { ascending: true });

  if (error?.code === "42703") {
    return (
      <p className="mt-6 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
        Run 006_confirmed_at.sql in Supabase to turn on room check reminders.
      </p>
    );
  }
  const rows = (data ?? []) as unknown as Row[];
  const byAgent = new Map<string, Row[]>();
  for (const r of rows) {
    const key = r.agents ? `${r.agents.name}|${r.agents.whatsapp}` : "No agent|";
    byAgent.set(key, [...(byAgent.get(key) ?? []), r]);
  }

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">
        Needs checking {rows.length > 0 && <span className="text-red-600">({rows.length})</span>}
      </h2>
      <p className="text-sm text-neutral-500">
        Rooms not confirmed for {CHECK_AFTER_DAYS}+ days. After {HIDE_AFTER_DAYS} days they hide from students until you
        confirm them.
      </p>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-green-700">All rooms are up to date.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-4">
          {[...byAgent.values()].map((group) => {
            const agent = group[0].agents;
            return (
              <div key={agent ? agent.whatsapp : "none"} className="rounded-lg border border-neutral-200">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 p-3">
                  <p className="text-sm font-semibold">
                    {agent?.name ?? "No agent"} · {group.length} room{group.length === 1 ? "" : "s"} to confirm
                  </p>
                  {agent && (
                    <a
                      href={whatsappLink(agent.whatsapp, availabilityMessage(agent.name, group))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md bg-green-700 px-3 py-1.5 text-sm font-medium text-white"
                    >
                      Ask agent (all {group.length})
                    </a>
                  )}
                </div>
                <ul className="divide-y divide-neutral-200">
                  {group.map((r, i) => {
                    const days = daysSince(r.confirmed_at);
                    const hidden = days >= HIDE_AFTER_DAYS;
                    return (
                      <li key={r.id} className="p-3 text-sm">
                        <p className="font-medium">{i + 1}. {r.title}</p>
                        <p className="text-neutral-500">
                          {r.area ? `${r.area} · ` : ""}{formatNaira(r.price)} · #{listingCode(r.id)} · checked {days} days ago
                          {hidden && <span className="ml-1 text-red-600">· hidden from students</span>}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <form action={confirmListing.bind(null, r.id, "/admin")}>
                            <button type="submit" className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium">Still available</button>
                          </form>
                          <form action={setListingStatus.bind(null, r.id, "taken", "/admin")}>
                            <button type="submit" className="rounded-md border border-red-300 px-3 py-1.5 font-medium text-red-700">Taken</button>
                          </form>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
