import type { Metadata } from "next";
import Link from "next/link";
import RoomAlertForm from "@/components/public/room-alert-form";
import { SafetyWarning } from "@/components/public/site-chrome";
import { isLocation } from "@/lib/locations";
import { BUDGETS, ROOM_TYPES, formatNaira, isOneOf } from "@/lib/options";
import { searchListings } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Request a room · FUT Homes",
  description:
    "Tell FUT Homes the area, room type and budget you want near FUTMINNA, and get an alert the moment a matching verified room is listed.",
};

// Shareable link Rhema sends clients: fut-homes.name.ng/request
// Optional prefill: ?location=gk&type=self_contain&max=350000
export default async function RequestPage({ searchParams }: PageProps<"/request">) {
  const sp = await searchParams;
  const location = typeof sp.location === "string" && isLocation(sp.location) ? sp.location : null;
  const type = typeof sp.type === "string" && isOneOf(ROOM_TYPES, sp.type) ? sp.type : null;
  const maxRaw = typeof sp.max === "string" ? Number(sp.max) : NaN;
  const max = (BUDGETS as readonly number[]).includes(maxRaw) ? maxRaw : null;

  // If the link was pre-filled and rooms like that are already listed,
  // say so up front. The form still takes their details for future alerts.
  const matches =
    location || type || max
      ? (
          await searchListings(
            { location, campus: null, area: null, type, max, sort: "near" },
            12,
          ).catch(() => [])
        )
          .filter((r) => r.status === "available")
          .slice(0, 3)
      : [];

  return (
    <div className="mx-auto w-full max-w-5xl min-[1100px]:max-w-6xl">
      <section className="mx-auto flex w-full flex-col gap-4 px-[18px] pt-7 pb-8 min-[700px]:max-w-2xl">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] leading-8 font-extrabold tracking-[-0.02em]">
            Request a room 🔔
          </h1>
          <p className="text-sm leading-5 font-medium text-muted">
            Fill this in once. When a verified room matching your area, type and budget is
            listed, we alert you immediately — before it fills up.
          </p>
        </div>
        {matches.length > 0 && (
          <div className="sticker flex flex-col gap-2 rounded-[22px] bg-sticker-mint p-[18px]">
            <p className="text-[17px] leading-6 font-extrabold">
              Good news — {matches.length === 1 ? "a room like that is" : "rooms like that are"} already listed:
            </p>
            {matches.map((m) => (
              <Link
                key={m.id}
                href={`/rooms/${m.id}`}
                className="flex items-center justify-between gap-3 rounded-md border-2 border-ink bg-white px-3 py-2.5 text-sm font-bold"
              >
                <span className="min-w-0">
                  {m.title}
                  {m.area ? (
                    <span className="block text-xs font-semibold text-muted">{m.area}</span>
                  ) : null}
                </span>
                <span className="shrink-0">{formatNaira(m.price)}</span>
              </Link>
            ))}
            <p className="text-xs leading-4 font-medium">
              Still fill the form below and we will alert you when new ones list too.
            </p>
          </div>
        )}
        <RoomAlertForm
          startOpen
          defaultLocation={location}
          defaultType={type}
          defaultMax={max}
        />
        <p className="text-sm font-medium">
          Prefer to look yourself?{" "}
          <Link href="/rooms" className="font-extrabold underline">
            Browse available rooms
          </Link>
        </p>
        <SafetyWarning />
      </section>
    </div>
  );
}
