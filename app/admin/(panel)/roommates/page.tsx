import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { LOCATIONS, isLocation } from "@/lib/locations";
import { formatNaira, formatWhatsapp, isOneOf, videoUrl } from "@/lib/options";
import { whatsappLink } from "@/lib/contact";
import RoommateVideoField from "@/components/admin/roommate-video-field";
import {
  CLEANLINESS_OPTIONS,
  GENDERS,
  LEVELS,
  OCCUPANT_OPTIONS,
  ROOMMATE_STATUS_LABEL,
  SITUATION_BADGE,
  ROOM_TYPE_PREFS,
  SLEEP_OPTIONS,
  SOCIAL_OPTIONS,
  STUDY_OPTIONS,
  STAY_MONTH_OPTIONS,
  ROOMMATE_MARKUP,
  listedSharePrice,
  occupancyLabel,
  makeListingBlocker,
  roommateWhatsappMessage,
  stayLabel,
  staySummary, isFlexibleMoveIn,
  suggestedMatches,
  isPublicCardLive,
  publicCardBlocker,
  publicCardState,
  stripCardToken,
  type RoommateApplication,
  type RoommateStatus,
} from "@/lib/roommates";
import { createClient } from "@/lib/supabase/server";
import { deleteRoommateApplication, makeRoommateListing, pairRoommates, saveRoommateEdit, saveRoommateNote, setPublicCard, setRoommateStatus } from "./actions";

export const instant = false;

export const metadata: Metadata = {
  title: "Roommates · FUT Homes admin",
  robots: { index: false },
};

const STATUS_STYLE: Record<RoommateStatus, string> = {
  new: "bg-amber-100 text-amber-800",
  matched: "bg-green-100 text-green-800",
  closed: "bg-neutral-200 text-neutral-600",
};

const FILTERS: { id: RoommateStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "Looking" },
  { id: "matched", label: "Matched" },
  { id: "closed", label: "Closed" },
];

function locationLabel(app: RoommateApplication): string {
  if (app.location === "anywhere") return "Anywhere";
  return isLocation(app.location) ? LOCATIONS[app.location].full : app.location;
}

function labelOf(options: Record<string, string>, value: string): string {
  return isOneOf(options, value) ? options[value] : value;
}

// Has-room vs needs-room at a glance. Legacy applications (before
// the form asked) honestly show "Not stated — ask".
function SituationBadge({ app }: { app: RoommateApplication }) {
  if (!app.situation) {
    return (
      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
        Not stated — ask
      </span>
    );
  }
  return (
    <span
      className={`rounded px-2 py-0.5 text-xs font-bold ${
        app.situation === "has_room" ? "bg-green-700 text-white" : "bg-violet-700 text-white"
      }`}
    >
      {SITUATION_BADGE[app.situation]}
    </span>
  );
}

export default async function RoommatesAdminPage({
  searchParams,
}: PageProps<"/admin/roommates">) {
  await connection();
  const sp = await searchParams;
  const filterRaw = String(sp.status ?? "all");
  const filter = FILTERS.some((f) => f.id === filterRaw) ? filterRaw : "all";
  const selectedId = String(sp.app ?? "");
  const query = String(sp.q ?? "").trim().toLowerCase();
  const situationRaw = String(sp.situation ?? "all");
  const situationFilter = ["has_room", "needs_room", "not_stated"].includes(situationRaw) ? situationRaw : "all";
  const supabase = await createClient();
  const [{ data, error }, { data: cheapest }] = await Promise.all([
    supabase
      .from("roommate_applications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300),
    // Cheapest shared room, for the budget side of suggestions. Shared
    // listings are priced per person's share, so the room total a pair
    // must reach is twice the cheapest share.
    supabase
      .from("listings")
      .select("price")
      .eq("room_type", "shared")
      .eq("status", "available")
      .eq("is_published", true)
      .order("price", { ascending: true })
      .limit(1),
  ]);
  const applications = (data ?? []) as RoommateApplication[];
  const { data: interestRows } = await supabase
    .from("roommate_card_interests")
    .select("id, application_id, name, whatsapp, created_at")
    .order("created_at", { ascending: false }).limit(100);
  const interests = (interestRows ?? []) as { id: string; application_id: string; name: string; whatsapp: string; created_at: string }[];
  const cheapestSharedTotal =
    cheapest && cheapest.length > 0 ? Number(cheapest[0].price) * 2 : null;
  const byId = new Map(applications.map((a) => [a.id, a]));
  const counts = {
    all: applications.length,
    new: applications.filter((a) => a.status === "new").length,
    matched: applications.filter((a) => a.status === "matched").length,
    closed: applications.filter((a) => a.status === "closed").length,
  };
  const selected = selectedId ? applications.find((a) => a.id === selectedId) ?? null : null;
  const visible = selected
    ? [selected]
    : applications.filter((a) =>
        (filter === "all" || a.status === filter) &&
        (situationFilter === "all" ||
          (situationFilter === "not_stated" ? !a.situation : a.situation === situationFilter)) &&
        (!query || [a.name, a.whatsapp, a.email ?? "", locationLabel(a), a.lodge_name ?? ""].join(" ").toLowerCase().includes(query)),
      );

  return (
    <div className="flex flex-col gap-5">
      <div>
        {selected && (
          <Link href="/admin/roommates" className="mb-2 inline-block text-sm font-semibold underline">
            ← All roommate applications
          </Link>
        )}
        <h1 className="text-2xl font-semibold">{selected ? selected.name : "Roommates"}</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {selected ? "Full application. Edit, match, publish or close from here." : "Tap an application to see the full details. Match by hand, introduce on WhatsApp."}
          {counts.new > 0 ? ` ${counts.new} looking.` : ""}
          {` ${applications.filter((a) => a.status === "new" && a.situation === "has_room").length} have a room · ${applications.filter((a) => a.status === "new" && a.situation === "needs_room").length} need a room · ${applications.filter((a) => a.status === "new" && !a.situation).length} not stated.`}
        </p>
      </div>

      {String(sp.error ?? "") === "situation-sql" && (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          That value could not save yet — run migrations 025/026 in Supabase first (SQL Editor → New
          query → paste → Run), then save again.
        </p>
      )}

      {String(sp.deleted ?? "") === "1" && (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm font-semibold text-green-800">
          Application deleted.
        </p>
      )}
      {String(sp.error ?? "") === "delete" && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-800">
          That application could not be deleted. Try again.
        </p>
      )}
      {String(sp.saved ?? "") === "edit" && (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm font-semibold text-green-800">
          Roommate card saved. The public card and its Rooms listing now use the edited details.
        </p>
      )}
      {String(sp.error ?? "") === "edit" && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-800">
          That edit could not save. Check the name, WhatsApp number, email, price and occupant
          counts — already in the room must be less than total occupants — then save again.
        </p>
      )}

      {String(sp.error ?? "") === "listing-blocked" && (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          That room cannot become a listing yet. No video means no site listing, and the student
          must give listing permission, lodge name, move-in date and length first.
        </p>
      )}
      {String(sp.error ?? "") === "listing" && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-800">
          The Rooms listing could not be created. Check the application and try again.
        </p>
      )}

      {String(sp.error ?? "") === "card-blocked" && (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          That card cannot go public yet. It needs has-room, owner permission ticked, area,
          move-in date and length first.
        </p>
      )}
      {String(sp.error ?? "") === "pair" && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-800">
          That pairing could not be made. Both students must still be looking and the same gender.
        </p>
      )}

      {!selected && (
        <>
          <form className="flex flex-wrap gap-2" action="/admin/roommates">
            {filter !== "all" && <input type="hidden" name="status" value={filter} />}
            {situationFilter !== "all" && <input type="hidden" name="situation" value={situationFilter} />}
            <input
              name="q"
              defaultValue={String(sp.q ?? "")}
              placeholder="Search name, number, area or lodge"
              className="min-w-0 flex-1 rounded-md border border-neutral-300 px-3 py-2 text-sm"
            />
            <button className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">Search</button>
            {query && <Link href="/admin/roommates" className="rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium">Clear</Link>}
          </form>
          <nav className="flex flex-wrap gap-2" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <Link
                key={f.id}
                href={f.id === "all" ? "/admin/roommates" : `/admin/roommates?status=${f.id}`}
                className={`rounded-full px-3 py-1.5 text-sm font-medium ${filter === f.id ? "bg-neutral-900 text-white" : "border border-neutral-300"}`}
              >
                {f.label} ({counts[f.id]})
              </Link>
            ))}
          </nav>
          <nav className="flex flex-wrap gap-2" aria-label="Filter by situation">
            {[
              { id: "all", label: "Has + needs room" },
              { id: "has_room", label: "Has room" },
              { id: "needs_room", label: "Needs room" },
              { id: "not_stated", label: "Not stated" },
            ].map((f) => (
              <Link
                key={f.id}
                href={f.id === "all" ? "/admin/roommates" : `/admin/roommates?situation=${f.id}`}
                className={`rounded-full px-3 py-1.5 text-sm font-medium ${situationFilter === f.id ? "bg-violet-700 text-white" : "border border-neutral-300"}`}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        </>
      )}

      {error ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm">
          Roommate matching is not set up in the database yet. Run{" "}
          <strong>supabase/migrations/023_roommate_applications.sql</strong> in Supabase (SQL
          Editor → New query → paste → Run), then reload.
        </p>
      ) : applications.length === 0 ? (
        <p className="text-neutral-600">
          No applications yet. Share the link:{" "}
          <Link href="/roommates" className="underline">fut-homes.name.ng/roommates</Link>
        </p>
      ) : visible.length === 0 ? (
        <p className="text-neutral-600">No applications match. Clear the search or filter to see everyone.</p>
      ) : !selected ? (
        <ul className="flex flex-col gap-2">
          {visible.map((app) => (
            <li key={app.id}>
              <Link
                href={`/admin/roommates?app=${app.id}`}
                className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3 text-sm transition hover:border-violet-400 hover:bg-violet-50"
              >
                <span className="flex size-11 flex-none items-center justify-center rounded-full bg-violet-100 text-base font-extrabold text-violet-800" aria-hidden="true">
                  {app.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <strong className="truncate text-[15px]">{app.name}</strong>
                    <SituationBadge app={app} />
                    <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[app.status]}`}>
                      {ROOMMATE_STATUS_LABEL[app.status]}
                    </span>
                    {app.situation === "has_room" && isPublicCardLive(app) && (
                      <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">Card live</span>
                    )}
                    {app.listing_id && (
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">In Rooms</span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-neutral-600">
                    {GENDERS[app.gender]}{app.level ? ` · ${app.level}` : ""} · {locationLabel(app)} · {labelOf(ROOM_TYPE_PREFS, app.room_type_pref)}
                    {app.situation === "has_room" ? (app.video_path ? " · ▶ video" : " · no video") : ""}
                  </span>
                  <span className="block truncate text-xs text-neutral-500">
                    Applied {new Date(app.created_at).toLocaleDateString("en-NG")}
                    {staySummary(app) ? ` · ${staySummary(app)}` : ""}
                  </span>
                </span>
                <span className="flex-none text-right">
                  <strong className="block">{formatNaira(listedSharePrice(app))}</strong>
                  <span className="text-xs text-neutral-500">{app.situation === "has_room" ? "listed share" : "max share"}</span>
                </span>
                <span className="flex-none text-lg text-neutral-400" aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col gap-4">
          {visible.map((app) => {
            const partner = app.matched_with ? byId.get(app.matched_with) : null;
            const suggestions = suggestedMatches(app, applications, cheapestSharedTotal);
            const openOthers = applications.filter(
              (o) => o.id !== app.id && o.status === "new" && o.gender === app.gender,
            );
            return (
              <li key={app.id} className="flex flex-col gap-3 rounded-lg border border-neutral-200 p-4 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2 text-base font-semibold">
                    {app.name} · {GENDERS[app.gender]}
                    {app.level ? ` · ${app.level}` : ""}
                    <SituationBadge app={app} />
                  </span>
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[app.status]}`}>
                    {ROOMMATE_STATUS_LABEL[app.status]}
                    {partner ? ` with ${partner.name}` : ""}
                  </span>
                </div>

                <p className="text-lg font-semibold">
                  {formatNaira(listedSharePrice(app))}{" "}
                  <span className="text-sm font-normal text-neutral-500">
                    {app.situation === "has_room"
                      ? app.total_rent && app.occupants
                        ? `incoming pays listed · total rent ${formatNaira(app.total_rent)} shared by ${app.occupants}${occupancyLabel(app) ? ` · ${occupancyLabel(app)}` : " · already-in-room count not stated — ask"} · incoming share ${formatNaira(app.budget)} + ${formatNaira(ROOMMATE_MARKUP)} markup`
                        : `listed · owner amount ${formatNaira(app.budget)} + ${formatNaira(ROOMMATE_MARKUP)} markup · ⚠ confirm: was ${formatNaira(app.budget)} total rent or incoming share?`
                      : "max share budget"}{" "}
                    {app.stay_months
                      ? `· total for ${stayLabel(app.stay_months)}`
                      : "· /year (length not stated — ask)"}{" "}
                    · {locationLabel(app)} · {labelOf(ROOM_TYPE_PREFS, app.room_type_pref)}
                    {app.situation === "has_room" && app.lodge_name ? ` · Lodge: ${app.lodge_name}` : ""}
                  </span>
                </p>
                {staySummary(app) ? (
                  <p className="font-semibold text-neutral-800">{staySummary(app)}</p>
                ) : (
                  <p className="font-semibold text-amber-800">Move-in / length not stated — ask.</p>
                )}
                {app.situation === "has_room" && (
                  <p className="text-neutral-700">
                    {app.video_path ? (
                      <a className="font-semibold underline" href={videoUrl(app.video_path)} target="_blank" rel="noopener noreferrer">
                        Watch room video
                      </a>
                    ) : (
                      <span className="font-semibold text-amber-800">No room video yet — ask on WhatsApp.</span>
                    )}
                  </p>
                )}

                <dl className="grid grid-cols-1 gap-1 text-neutral-700 sm:grid-cols-2">
                  <div>
                    <dt className="inline font-semibold">WhatsApp: </dt>
                    <dd className="inline">
                      <a
                        className="underline"
                        href={whatsappLink(app.whatsapp, roommateWhatsappMessage(app))}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {formatWhatsapp(app.whatsapp)}
                      </a>
                    </dd>
                  </div>
                  {app.email && (
                    <div>
                      <dt className="inline font-semibold">Email: </dt>
                      <dd className="inline">
                        <a className="underline" href={`mailto:${app.email}`}>{app.email}</a>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="inline font-semibold">Sleep: </dt>
                    <dd className="inline">{labelOf(SLEEP_OPTIONS, app.sleep)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Study: </dt>
                    <dd className="inline">{labelOf(STUDY_OPTIONS, app.study)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Cleanliness: </dt>
                    <dd className="inline">{labelOf(CLEANLINESS_OPTIONS, app.cleanliness)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Social: </dt>
                    <dd className="inline">{labelOf(SOCIAL_OPTIONS, app.social)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Applied: </dt>
                    <dd className="inline">{new Date(app.created_at).toLocaleDateString("en-NG")}</dd>
                  </div>
                </dl>
                {app.notes && (
                  <p className="text-neutral-700">
                    <span className="font-semibold">Note: </span>
                    {app.notes}
                  </p>
                )}

                {app.status === "new" && (
                  <div className="rounded-md bg-neutral-50 p-3">
                    <p className="font-semibold">Suggested matches</p>
                    {suggestions.length === 0 ? (
                      <p className="mt-1 text-neutral-600">
                        No fit yet — has-room pairs only with needs-room whose max share covers
                        the listed incoming share; two needs-room can pair to split a new room.
                        Same gender and compatible area required
                        {cheapestSharedTotal
                          ? ` or adding up to ${formatNaira(cheapestSharedTotal)} (cheapest shared room total)`
                          : ""}
                        .
                      </p>
                    ) : (
                      <ul className="mt-1 flex flex-col gap-1.5">
                        {suggestions.map((s) => (
                          <li key={s.app.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong>{s.app.name}</strong>{" "}
                              <SituationBadge app={s.app} />{" "}
                              {s.pairKind === "has+needs" ? "· has+needs pair " : ""}
                              {s.app.level ? ` · ${s.app.level}` : ""} · {formatNaira(listedSharePrice(s.app))}{s.app.situation === "has_room" ? " listed" : " budget"} ·{" "}
                              {locationLabel(s.app)} · together {formatNaira(s.combinedBudget)} ·{" "}
                              {s.score}/4 lifestyle ({s.matchedOn.join(", ") || "none"})
                            </span>
                            <form action={pairRoommates.bind(null, app.id)}>
                              <input type="hidden" name="partner_id" value={s.app.id} />
                              <button
                                type="submit"
                                className="rounded-md bg-green-700 px-3 py-1.5 font-medium text-white"
                              >
                                Pair them
                              </button>
                            </form>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={whatsappLink(app.whatsapp, roommateWhatsappMessage(app))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-md bg-green-700 px-3 py-2 font-medium text-white"
                  >
                    WhatsApp student
                  </a>
                  {app.status === "new" && openOthers.length > 0 && (
                    <form action={pairRoommates.bind(null, app.id)} className="flex items-center gap-2">
                      <select
                        name="partner_id"
                        required
                        defaultValue=""
                        aria-label={`Pair ${app.name} with`}
                        className="h-10 rounded-md border border-neutral-300 px-2"
                      >
                        <option value="" disabled>
                          Pair with…
                        </option>
                        {openOthers.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} · {o.situation ? SITUATION_BADGE[o.situation] : "Not stated"} ·{" "}
                            {formatNaira(listedSharePrice(o))}{o.situation === "has_room" ? " listed" : ""} · {locationLabel(o)}
                          </option>
                        ))}
                      </select>
                      <button type="submit" className="rounded-md bg-neutral-900 px-3 py-2 font-medium text-white">
                        Pair
                      </button>
                    </form>
                  )}
                  {app.status !== "matched" && (
                    <form action={setRoommateStatus.bind(null, app.id, "matched")}>
                      <button type="submit" className="rounded-md border border-neutral-300 px-3 py-2 font-medium">
                        Mark matched
                      </button>
                    </form>
                  )}
                  {app.status !== "closed" && (
                    <form action={setRoommateStatus.bind(null, app.id, "closed")}>
                      <button type="submit" className="rounded-md border border-neutral-300 px-3 py-2 font-medium text-red-700">
                        Close
                      </button>
                    </form>
                  )}
                  {app.status !== "new" && (
                    <form action={setRoommateStatus.bind(null, app.id, "new")}>
                      <button type="submit" className="rounded-md border border-neutral-300 px-3 py-2 font-medium">
                        Back to looking
                      </button>
                    </form>
                  )}
                </div>

                <details className="rounded-md bg-neutral-50 p-3">
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                    Edit card — details, price and video
                  </summary>
                  <form action={saveRoommateEdit.bind(null, app.id)} className="mt-3 flex flex-col gap-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1 font-semibold">
                        Name
                        <input name="name" required defaultValue={app.name} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        WhatsApp number
                        <input name="whatsapp" required inputMode="tel" defaultValue={formatWhatsapp(app.whatsapp)} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Email (optional)
                        <input name="email" type="email" defaultValue={app.email ?? ""} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1 font-semibold">
                          Gender
                          <select name="gender" defaultValue={app.gender} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                            {Object.entries(GENDERS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1 font-semibold">
                          Level
                          <select name="level" defaultValue={app.level ?? ""} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                            <option value="">Not stated</option>
                            {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                          </select>
                        </label>
                      </div>
                      <label className="flex flex-col gap-1 font-semibold">
                        Room situation
                        <select name="situation" defaultValue={app.situation ?? ""} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                          <option value="">Not stated — ask</option>
                          <option value="has_room">Has a room</option>
                          <option value="needs_room">Needs a room</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Lodge name (private, if has room)
                        <input name="lodge_name" defaultValue={app.lodge_name ?? ""} placeholder="Exact lodge — never shown publicly" className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Area
                        <select name="location" defaultValue={app.location} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                          <option value="anywhere">Anywhere</option>
                          {Object.entries(LOCATIONS).map(([v, l]) => <option key={v} value={v}>{l.full}</option>)}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Room type
                        <select name="room_type_pref" defaultValue={app.room_type_pref} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                          {Object.entries(ROOM_TYPE_PREFS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Total rent for whole room (has room)
                        <input name="total_rent" inputMode="numeric" defaultValue={app.total_rent ?? ""} placeholder="e.g. 400000" className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1 font-semibold">
                          Total occupants
                          <select name="occupants" defaultValue={app.occupants ?? ""} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                            <option value="">Not stated</option>
                            {OCCUPANT_OPTIONS.map((n) => <option key={n} value={n}>{n} total</option>)}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1 font-semibold">
                          Already in room
                          <input name="already_occupants" inputMode="numeric" defaultValue={app.already_occupants ?? ""} placeholder="Including student" className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                        </label>
                      </div>
                      <label className="flex flex-col gap-1 font-semibold">
                        Share / budget owner amount
                        <input name="budget" inputMode="numeric" defaultValue={app.budget} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                        <span className="text-xs font-medium text-neutral-600">Has room: if total rent and total occupants are filled, the share is recalculated from them. Listed price adds the {formatNaira(ROOMMATE_MARKUP)} markup.</span>
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1 font-semibold">
                          Move in
                          <input type="date" name="move_in_date" defaultValue={app.move_in_date ?? ""} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2" />
                        </label>
                        <label className="flex flex-col gap-1 font-semibold">
                          Length
                          <select name="stay_months" defaultValue={app.stay_months ?? ""} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                            <option value="">Not stated</option>
                            {STAY_MONTH_OPTIONS.map((m) => <option key={m} value={m}>{stayLabel(m)}</option>)}
                          </select>
                        </label>
                      </div>
                      <label className="flex flex-col gap-1 font-semibold">
                        Sleep
                        <select name="sleep" defaultValue={app.sleep} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                          {Object.entries(SLEEP_OPTIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Study
                        <select name="study" defaultValue={app.study} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                          {Object.entries(STUDY_OPTIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Cleanliness
                        <select name="cleanliness" defaultValue={app.cleanliness} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                          {Object.entries(CLEANLINESS_OPTIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Social
                        <select name="social" defaultValue={app.social} className="min-h-11 rounded-md border border-neutral-300 bg-white px-2">
                          {Object.entries(SOCIAL_OPTIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                    </div>
                    <label className="flex flex-col gap-1 font-semibold">
                      Student note
                      <textarea name="notes" rows={3} defaultValue={app.notes ?? ""} className="rounded-md border border-neutral-300 bg-white px-2 py-2" />
                    </label>
                    <RoommateVideoField initialPath={app.video_path} />
                    <div className="flex flex-wrap gap-4">
                      <label className="flex min-h-11 items-center gap-2">
                        <input type="checkbox" name="move_in_flexible" defaultChecked={isFlexibleMoveIn(app)} className="h-5 w-5 accent-green-700" />
                        Exact date unknown — on resumption
                      </label>
                      <label className="flex min-h-11 items-center gap-2">
                        <input type="checkbox" name="listing_permission" defaultChecked={app.listing_permission === true} className="h-5 w-5 accent-green-700" />
                        Listing / public card permission
                      </label>
                    </div>
                    <button type="submit" className="min-h-11 self-start rounded-md bg-neutral-900 px-4 py-2 font-medium text-white">
                      Save changes
                    </button>
                  </form>
                </details>

                {app.situation === "has_room" && (
                  <div className="flex flex-wrap items-center gap-2 rounded-md bg-neutral-50 p-3">
                    {app.listing_id ? (
                      <Link href={`/admin/listings/${app.listing_id}`} className="rounded-md bg-green-700 px-3 py-2 font-medium text-white">
                        Open Rooms listing
                      </Link>
                    ) : (
                      <>
                        <form action={makeRoommateListing.bind(null, app.id)}>
                          <button
                            type="submit"
                            disabled={makeListingBlocker(app) !== null}
                            className="rounded-md bg-green-700 px-3 py-2 font-medium text-white disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
                          >
                            Publish in Rooms
                          </button>
                        </form>
                        <span className="text-neutral-600">
                          {makeListingBlocker(app) ??
                            `Publishes this space in Rooms with the video at ${formatNaira(listedSharePrice(app))} (owner ${formatNaira(app.budget)} + ${formatNaira(ROOMMATE_MARKUP)} markup included).`}
                        </span>
                      </>
                    )}
                  </div>
                )}


                {app.situation === "has_room" && (() => {
                  const state = publicCardState(app);
                  const live = isPublicCardLive(app);
                  const blocker = publicCardBlocker(app);
                  const mine = interests.filter((i) => i.application_id === app.id);
                  return (
                    <div className="flex flex-col gap-2 rounded-md bg-violet-50 p-3">
                      <p className="font-semibold">
                        Public roommate card: {live ? `LIVE until ${new Date(state.expiresAt!).toLocaleDateString("en-NG")}` : state.status === "approved" ? "Expired — refresh to show again" : state.status === "hidden" ? "Hidden" : "Not approved yet"}
                        {mine.length ? ` · ${mine.length} interest${mine.length === 1 ? "" : "s"}` : ""}
                      </p>
                      <p className="text-neutral-600">Area only on the card — no name, number or lodge. {app.video_path ? "Video with FUT Homes." : "No video yet badge will show."} Expires in 14 days unless refreshed.</p>
                      {blocker && <p className="font-semibold text-amber-800">{blocker}</p>}
                      <div className="flex flex-wrap gap-2">
                        <form action={setPublicCard.bind(null, app.id, live ? "refresh" : "approve")}>
                          <button type="submit" disabled={!!blocker} className="min-h-11 rounded-md bg-violet-700 px-3 py-2 font-medium text-white disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600">{live ? "Refresh 14 days" : "Approve public card"}</button>
                        </form>
                        {state.status === "approved" && (
                          <form action={setPublicCard.bind(null, app.id, "hide")}>
                            <button type="submit" className="min-h-11 rounded-md border border-neutral-300 bg-white px-3 py-2 font-medium text-red-700">Hide card</button>
                          </form>
                        )}
                      </div>
                      {mine.length > 0 && (
                        <ul className="flex flex-col gap-1">
                          {mine.map((i) => (
                            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2">
                              <span>{i.name} · {new Date(i.created_at).toLocaleDateString("en-NG")}</span>
                              <a className="font-semibold underline" target="_blank" rel="noopener noreferrer" href={whatsappLink(i.whatsapp, `Hello ${i.name.trim().split(/\s+/)[0]}, this is FUT Homes. You showed interest in a roommate card in ${locationLabel(app)}. Are you still interested?`)}>WhatsApp {formatWhatsapp(i.whatsapp)}</a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })()}

                <form action={saveRoommateNote.bind(null, app.id)} className="flex items-center gap-2">
                  <input
                    name="admin_note"
                    defaultValue={stripCardToken(app.admin_note)}
                    placeholder="Private note (only admin sees this)"
                    className="h-10 min-w-0 flex-1 rounded-md border border-neutral-300 px-2"
                  />
                  <button type="submit" className="rounded-md border border-neutral-300 px-3 py-2 font-medium">
                    Save note
                  </button>
                </form>
                <details className="rounded-md border border-red-200 bg-red-50 p-3">
                  <summary className="cursor-pointer font-semibold text-red-800">Delete this application</summary>
                  <p className="mt-2 text-neutral-700">
                    This permanently removes {app.name}&apos;s application{app.listing_id ? " and unpublishes its Rooms listing" : ""}. It cannot be undone.
                  </p>
                  <form action={deleteRoommateApplication.bind(null, app.id)} className="mt-2">
                    <button type="submit" className="min-h-11 rounded-md bg-red-700 px-4 py-2 font-semibold text-white">
                      Yes, delete permanently
                    </button>
                  </form>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
