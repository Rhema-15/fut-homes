import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CAMPUSES, ROOM_TYPES, type Campus, type RoomType, formatNaira, photoUrl } from "@/lib/options";
import { deleteTakenListings, setListingStatus } from "./actions";
import ConfirmButton from "@/components/admin/confirm-button";
import { offSiteReason } from "@/lib/listing-state";

export const instant = false;
export const metadata: Metadata = { title: "Listings · FUT Homes admin", robots: { index: false } };

type Row = {
  id: string;
  title: string;
  agent_id: string | null;
  room_type: RoomType | null;
  campus: Campus | null;
  area: string | null;
  price: number | null;
  status: "available" | "taken";
  video_path: string | null;
  is_published: boolean;
  admin_note?: string | null;
  confirmed_at?: string | null;
  taken_at?: string | null;
  agents: { name: string; is_active: boolean } | null;
  listing_photos: { path: string; position: number }[];
};

export default async function ListingsPage({ searchParams }: PageProps<"/admin/listings">) {
  await connection();
  const { agent, show } = await searchParams;
  const agentId = typeof agent === "string" && agent ? agent : null;
  // Taken rooms live in their own tab so the main list stays short.
  const showTaken = show === "taken";
  const supabase = await createClient();
  const BASE =
    "id, agent_id, title, room_type, campus, area, price, status, video_path, is_published, agents(name, is_active), listing_photos(path, position)";
  // Newest columns first; older databases (before SQL 006/008) fall back.
  const run = (cols: string) => {
    let query = supabase.from("listings").select(cols).order("created_at", { ascending: false });
    if (agentId) query = query.eq("agent_id", agentId);
    return query;
  };
  const load = async () => {
    for (const extra of [", admin_note, confirmed_at, taken_at", ", confirmed_at, taken_at", ""]) {
      const res = await run(BASE + extra);
      if (res.error?.code !== "42703") return res;
    }
    return run(BASE);
  };
  const [{ data, error }, { data: agentRows }] = await Promise.all([
    load(),
    supabase.from("agents").select("id, name").order("name"),
  ]);
  const all = (data ?? []) as unknown as Row[];
  const takenCount = all.filter((l) => l.status === "taken").length;
  const listings = all.filter((l) => (l.status === "taken") === showTaken);
  const tabHref = (taken: boolean) => {
    const q = new URLSearchParams();
    if (agentId) q.set("agent", agentId);
    if (taken) q.set("show", "taken");
    const s = q.toString();
    return `/admin/listings${s ? `?${s}` : ""}`;
  };
  const agents = agentRows ?? [];

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Listings</h1>
        <div className="flex gap-2">
          <Link href="/admin/listings/bulk" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium">
            Bulk add
          </Link>
          <Link href="/admin/listings/new" className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
            Add listing
          </Link>
        </div>
      </div>

      <nav className="mt-4 flex gap-4 border-b border-neutral-200 text-sm">
        <Link
          href={tabHref(false)}
          className={"-mb-px border-b-2 pb-2 " + (!showTaken ? "border-neutral-900 font-semibold" : "border-transparent text-neutral-600")}
        >
          Available ({all.length - takenCount})
        </Link>
        <Link
          href={tabHref(true)}
          className={"-mb-px border-b-2 pb-2 " + (showTaken ? "border-neutral-900 font-semibold" : "border-transparent text-neutral-600")}
        >
          Taken ({takenCount})
        </Link>
      </nav>

      {/* Pick an agent to see only their rooms (works without JavaScript). */}
      <form className="mt-4 flex gap-2">
        {showTaken && <input type="hidden" name="show" value="taken" />}
        <select
          name="agent"
          defaultValue={agentId ?? ""}
          aria-label="Show rooms from"
          className="min-w-0 flex-1 rounded-md border border-neutral-300 px-3 py-2 text-base"
        >
          <option value="">All agents</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium">
          Show
        </button>
      </form>
      {agentId && (
        <p className="mt-2 text-sm text-neutral-600">
          {listings.length} room{listings.length === 1 ? "" : "s"} from {agents.find((a) => a.id === agentId)?.name ?? "this agent"}.{" "}
          <Link href="/admin/listings" className="underline">
            Show all
          </Link>
        </p>
      )}

      {showTaken && listings.length > 0 && (
        <form action={deleteTakenListings.bind(null, agentId)} className="mt-4">
          <ConfirmButton
            message={`Delete all ${listings.length} taken room${listings.length === 1 ? "" : "s"}${agentId ? " from this agent" : ""}, with their photos and videos? This can't be undone. Receipts are kept.`}
            className="w-full rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-700"
          >
            Delete all {listings.length} taken room{listings.length === 1 ? "" : "s"}
          </ConfirmButton>
        </form>
      )}

      {error && <p className="mt-6 text-sm text-red-600">Couldn&apos;t load listings: {error.message}</p>}
      {!error && listings.length === 0 && (
        <p className="mt-6 text-neutral-500">
          {showTaken ? "No taken rooms." : agentId ? "No available rooms from this agent." : "No available rooms."}
        </p>
      )}

      <ul className="mt-6 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
        {listings.map((l) => {
          const cover = [...l.listing_photos].sort((a, b) => a.position - b.position)[0];
          const reason = offSiteReason({
            ...l,
            photoCount: l.listing_photos.length,
            agent_active: l.agents?.is_active ?? null,
          });
          return (
            <li key={l.id} className="flex items-start gap-3 p-3">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl(cover.path)} alt="" className="h-16 w-20 shrink-0 rounded-md object-cover" />
              ) : (
                <div className="h-16 w-20 shrink-0 rounded-md bg-neutral-200" />
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/admin/listings/${l.id}`} className="block truncate font-medium hover:underline">
                  {l.title}
                </Link>
                <p className="text-sm text-neutral-500">
                  {l.room_type ? ROOM_TYPES[l.room_type] : "Type ?"} · {l.area ? `${l.area}, ` : ""}
                  {l.campus ? CAMPUSES[l.campus] : "Campus ?"}
                </p>
                <p className="text-sm">
                  {l.price ? `${formatNaira(l.price)}/yr` : "Price ?"} ·{" "}
                  <span className="text-neutral-500">{l.agents?.name ?? "No agent"}</span>
                  {l.video_path && <span className="ml-2 text-xs text-neutral-500">▶ video</span>}
                  {l.status === "taken" && <span className="ml-2 text-xs text-red-600">Taken</span>}
                </p>
                {reason && <p className="mt-1 text-sm text-red-700">{reason}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Link href={`/admin/listings/${l.id}`} className="text-sm underline">
                  Edit
                </Link>
                <form action={setListingStatus.bind(null, l.id, l.status === "taken" ? "available" : "taken", "/admin/listings")}>
                  <button type="submit" className="text-xs text-neutral-600 underline">
                    {l.status === "taken" ? "Mark available" : "Mark taken"}
                  </button>
                </form>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
