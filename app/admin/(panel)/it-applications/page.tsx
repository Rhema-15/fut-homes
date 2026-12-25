import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AMENITIES, type Amenity } from "@/lib/amenities";
import {
  BELONGINGS_LABEL,
  CARETAKER_LABEL,
  IT_STATUS_LABEL,
  formatItDate,
  itWhatsappMessage,
  type ItApplication,
} from "@/lib/it-rooms";
import { LOCATIONS, isLocation } from "@/lib/locations";
import { ROOM_TYPES, formatNaira, formatWhatsapp, isOneOf, photoUrl, videoUrl } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { whatsappLink } from "@/lib/contact";
import { listingCode } from "@/lib/options";
import { createItListingDraft, setItStatus } from "./actions";

export const instant = false;

export const metadata: Metadata = {
  title: "IT applications · FUT Homes admin",
  robots: { index: false },
};

const ERRORS: Record<string, string> = {
  load: "That application could not be loaded. Reload and try again.",
  agent: "The owner's agent record could not be created. Try again.",
  listing: "The draft listing could not be created. Try again.",
  photos: "The photos could not be attached, so no draft was kept. Try again.",
};

const STATUS_STYLE: Record<string, string> = {
  new: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
  listed: "bg-neutral-900 text-white",
};

export default async function ItApplicationsPage({
  searchParams,
}: PageProps<"/admin/it-applications">) {
  await connection();
  const errorKey = String((await searchParams).error ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("it_applications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  const applications = (data ?? []) as ItApplication[];
  const newCount = applications.filter((a) => a.status === "new").length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">IT applications</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Students renting out their rooms while on industrial training.
          {newCount > 0 ? ` ${newCount} new.` : ""}
        </p>
      </div>

      {ERRORS[errorKey] && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-800">
          {ERRORS[errorKey]}
        </p>
      )}

      {error ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm">
          IT applications are not set up in the database yet. Run{" "}
          <strong>supabase/migrations/018_it_applications.sql</strong> in Supabase (SQL Editor → New
          query → paste → Run), then reload.
        </p>
      ) : applications.length === 0 ? (
        <p className="text-neutral-600">
          No applications yet. Share the link:{" "}
          <Link href="/it-rooms" className="underline">fut-homes.name.ng/it-rooms</Link>
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {applications.map((app) => {
            const typeLabel = isOneOf(ROOM_TYPES, app.room_type) ? ROOM_TYPES[app.room_type] : app.room_type;
            const locationLabel = isLocation(app.location) ? LOCATIONS[app.location].full : app.location;
            return (
              <li key={app.id} className="flex flex-col gap-3 rounded-lg border border-neutral-200 p-4 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-base font-semibold">
                    {typeLabel} · {app.area}, {locationLabel}
                  </span>
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[app.status]}`}>
                    {IT_STATUS_LABEL[app.status]}
                  </span>
                </div>

                <p className="text-lg font-semibold">
                  {formatNaira(app.price_6_months)} <span className="text-sm font-normal text-neutral-500">for 6 months (owner&apos;s price — add markup)</span>
                </p>

                <dl className="grid grid-cols-1 gap-1 text-neutral-700 sm:grid-cols-2">
                  <div>
                    <dt className="inline font-semibold">Owner: </dt>
                    <dd className="inline">
                      {app.full_name}
                      {app.level_department ? ` · ${app.level_department}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">WhatsApp: </dt>
                    <dd className="inline">
                      <a
                        className="underline"
                        href={`https://wa.me/${app.whatsapp}?text=${encodeURIComponent(
                          `Hello ${app.full_name.split(" ")[0]}, this is FUT Homes about your IT room application.`,
                        )}`}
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
                      <dd className="inline"><a className="underline" href={`mailto:${app.email}`}>{app.email}</a></dd>
                    </div>
                  )}
                  <div>
                    <dt className="inline font-semibold">Available: </dt>
                    <dd className="inline">
                      {formatItDate(app.available_from)} to {formatItDate(app.available_till)}
                    </dd>
                  </div>
                  {app.lodge_name && (
                    <div>
                      <dt className="inline font-semibold">Lodge: </dt>
                      <dd className="inline">{app.lodge_name}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="inline font-semibold">Caretaker: </dt>
                    <dd className="inline">{CARETAKER_LABEL[app.caretaker_permission]}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Belongings: </dt>
                    <dd className="inline">{BELONGINGS_LABEL[app.belongings]}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Applied: </dt>
                    <dd className="inline">{new Date(app.created_at).toLocaleDateString("en-NG")}</dd>
                  </div>
                </dl>

                {app.amenities?.length > 0 && (
                  <p className="text-neutral-700">
                    <span className="font-semibold">Inside: </span>
                    {app.amenities
                      .map((a) => (a in AMENITIES ? AMENITIES[a as Amenity] : a))
                      .join(", ")}
                  </p>
                )}
                {app.notes && <p className="text-neutral-700"><span className="font-semibold">Note: </span>{app.notes}</p>}

                {app.photo_paths?.length > 0 && (
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {app.photo_paths.map((path, i) => (
                      <li key={path}>
                        <a href={photoUrl(path)} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photoUrl(path)}
                            alt={`Room photo ${i + 1}`}
                            loading="lazy"
                            className="aspect-square w-full rounded-md object-cover"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {app.video_path && (
                  <video src={videoUrl(app.video_path)} controls preload="metadata" className="w-full max-w-md rounded-md bg-black" />
                )}

                {(app.emailed_received_at || app.emailed_listed_at || app.emailed_paid_at) && (
                  <p className="text-neutral-500">
                    Emailed:{[app.emailed_received_at && " received", app.emailed_listed_at && " · listed", app.emailed_paid_at && " · paid"].filter(Boolean).join("")}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a href={whatsappLink(app.whatsapp, itWhatsappMessage(app, "received"))} target="_blank" rel="noopener noreferrer" className="rounded-md bg-green-700 px-3 py-2 font-medium text-white">
                    WhatsApp: received
                  </a>
                  {app.listing_id && (
                    <>
                      <a href={whatsappLink(app.whatsapp, itWhatsappMessage(app, "listed", `https://fut-homes.name.ng/r/${listingCode(app.listing_id)}`))} target="_blank" rel="noopener noreferrer" className="rounded-md bg-green-700 px-3 py-2 font-medium text-white">
                        WhatsApp: listed
                      </a>
                      <a href={whatsappLink(app.whatsapp, itWhatsappMessage(app, "paid"))} target="_blank" rel="noopener noreferrer" className="rounded-md bg-green-700 px-3 py-2 font-medium text-white">
                        WhatsApp: paid
                      </a>
                    </>
                  )}
                  {app.listing_id ? (
                    <Link
                      href={`/admin/listings/${app.listing_id}`}
                      className="rounded-md bg-neutral-900 px-3 py-2 font-medium text-white"
                    >
                      Open draft listing
                    </Link>
                  ) : (
                    <form action={createItListingDraft.bind(null, app.id)}>
                      <button type="submit" className="rounded-md bg-neutral-900 px-3 py-2 font-medium text-white">
                        Create listing draft
                      </button>
                    </form>
                  )}
                  {app.status !== "approved" && app.status !== "listed" && (
                    <form action={setItStatus.bind(null, app.id, "approved")}>
                      <button type="submit" className="rounded-md border border-neutral-300 px-3 py-2 font-medium">
                        Approve
                      </button>
                    </form>
                  )}
                  {app.status !== "rejected" && app.status !== "listed" && (
                    <form action={setItStatus.bind(null, app.id, "rejected")}>
                      <button type="submit" className="rounded-md border border-neutral-300 px-3 py-2 font-medium text-red-700">
                        Reject
                      </button>
                    </form>
                  )}
                  {(app.status === "approved" || app.status === "rejected") && (
                    <form action={setItStatus.bind(null, app.id, "new")}>
                      <button type="submit" className="rounded-md border border-neutral-300 px-3 py-2 font-medium">
                        Back to new
                      </button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
