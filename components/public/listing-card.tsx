import Link from "next/link";
import { placeLabel } from "@/lib/locations";
import type { PublicListing } from "@/lib/public-data";
import { BADGE_LABEL, badgeLevel } from "@/lib/agent-checks";
import {
  ROOM_TYPES,
  confirmedShort,
  formatDuration,
  formatNaira,
  formatWalkShort,
  isPartial,
  photoUrl,
  rentMonths,
  rentUnit,
  videoUrl,
} from "@/lib/options";
import { AMENITIES } from "@/lib/amenities";
import { newYearActive, wasPrice } from "@/lib/new-year";
import VideoCover from "@/components/public/video-cover";

const SHORT_AMENITY: Record<string, string> = {
  running_water: "Water",
  toilet_inside: "WC inside",
  prepaid_meter: "Prepaid",
  own_transformer: "Transformer",
  fenced: "Fenced",
  tiled: "Tiled",
  pop_ceiling: "POP",
  water_heater: "Heater",
};

// Store-style room card (researched 2026-12-26: Airbnb / Jumia / product
// card anatomy). One card everywhere. Photo first at one ratio, ONE badge
// on the photo, fixed text rows that truncate instead of wrapping, price
// big and pinned to the bottom so every row lines up.
function moveInTotal(listing: PublicListing): number | null {
  if (listing.agent_fee === null && listing.caution_fee === null) return null;
  return listing.price + (listing.agent_fee ?? 0) + (listing.caution_fee ?? 0);
}

export default function ListingCard({ listing, index = 0 }: { listing: PublicListing; index?: number }) {
  const taken = listing.status === "taken";
  const cover = listing.photos[0];
  const duration = listing.video_path ? formatDuration(listing.video_seconds) : null;
  const walk = formatWalkShort(listing.distance_km, listing.campus);
  const level = badgeLevel(listing.agent);
  const shared = listing.room_type === "shared";
  const total = moveInTotal(listing);
  const was = !taken && newYearActive() ? wasPrice(listing.price, listing.fees_note) : null;
  const newYear = was !== null;

  // One badge only, strongest signal wins.
  const badge = taken
    ? { text: "Taken", cls: "bg-error text-white" }
    : isPartial(listing.rent_months)
      ? { text: `Only ${rentMonths(listing.rent_months)} months`, cls: "bg-error text-white" }
      : confirmedShort(listing.confirmed_at)
        ? { text: `✓ ${confirmedShort(listing.confirmed_at)}`, cls: "bg-sticker-mint text-ink" }
        : level
          ? { text: BADGE_LABEL[level], cls: level === "trusted" ? "bg-brand-700 text-white" : "bg-white text-brand-700" }
          : null;

  const meta = [
    walk ?? (listing.campus === "bosso" ? "Near Bosso" : "Near GK"),
    ...listing.amenities.slice(0, 2).map((a) => SHORT_AMENITY[a] ?? AMENITIES[a]),
  ].join(" · ");

  const extraAmenities = listing.amenities.slice(0, 4).map((a) => SHORT_AMENITY[a] ?? AMENITIES[a]);

  return (
    <Link
      href={`/rooms/${listing.id}`}
      className={
        "group sticker relative flex h-full flex-col overflow-hidden rounded-[18px] bg-white text-ink " +
        // Desktop hover (2026-12-27, Rhema): card grows a bit and lifts,
        // extra info slides up. Hover-capable devices only, so touch
        // never sees it; reduced-motion users get no movement.
        "motion-safe:transition-[transform,box-shadow] motion-safe:duration-200 " +
        "[@media(hover:hover)]:hover:z-10 [@media(hover:hover)]:hover:shadow-[8px_8px_0_#160b33] " +
        "motion-safe:[@media(hover:hover)]:hover:scale-[1.03] " +
        (taken ? "opacity-75" : "")
      }
    >
      <span className="relative block aspect-[4/3] flex-none overflow-hidden border-b-2 border-ink bg-brand-50">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl(cover)}
            alt=""
            loading={index < 4 ? "eager" : "lazy"}
            decoding="async"
            className={"absolute inset-0 h-full w-full object-cover " + (taken ? "grayscale" : "")}
          />
        ) : listing.video_path ? (
          // No photo (roommate spaces often arrive with video only):
          // the video itself is the cover, first frame showing.
          <>
            <VideoCover src={videoUrl(listing.video_path)} taken={taken} />
            <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <span className="flex size-11 items-center justify-center rounded-full border-2 border-ink bg-white/90">
                <svg width="14" height="14" viewBox="0 0 24 24"><polygon points="7 4 20 12 7 20 7 4" fill="#160b33" /></svg>
              </span>
            </span>
          </>
        ) : null}
        {badge && (
          <span
            className={
              // When 🔥 Popular sits top-right, the main badge truncates
              // earlier so the two pills never collide on narrow cards.
              "absolute top-2 left-2 truncate rounded-full border-2 border-ink px-2.5 py-0.5 text-[11px] leading-4 font-extrabold sm:text-xs " +
              (listing.popular && !taken ? "max-w-[52%] " : "max-w-[calc(100%-16px)] ") +
              badge.cls
            }
          >
            {badge.text}
          </span>
        )}
        {listing.popular && !taken && (
          // 🔥 Popular (2026-12-28): second pill, top-right, so it never
          // hides the main badge (Taken > Only X months > Confirmed >
          // Verified, top-left) and clears photo count (bottom-right)
          // and video duration (bottom-left). Honest views only —
          // lib/popular.ts. Never on a taken room.
          <span className="absolute top-2 right-2 rounded-full border-2 border-ink bg-sticker-yellow px-2.5 py-0.5 text-[11px] leading-4 font-extrabold sm:text-xs">
            🔥 Popular
          </span>
        )}
        {listing.photos.length > 1 && (
          <span className="absolute right-2 bottom-2 rounded-full border-2 border-ink bg-white px-2 py-0.5 text-[11px] leading-4 font-bold">
            {listing.photos.length} photos
          </span>
        )}
        {listing.video_path && !taken && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-[11px] leading-4 font-bold text-white">
            <svg width="9" height="9" viewBox="0 0 24 24" aria-hidden="true">
              <polygon points="6 3 20 12 6 21 6 3" fill="currentColor" />
            </svg>
            {duration ?? "Video"}
          </span>
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col px-3 pt-2.5 pb-3 sm:px-3.5">
        <span className="flex items-center justify-between gap-2">
          <span className={"flex items-center gap-1.5 text-xs leading-4 font-extrabold " + (taken ? "text-error" : "text-success")}>
            <span className={"h-2 w-2 flex-none rounded-full " + (taken ? "bg-error" : "bg-success")} aria-hidden="true" />
            {taken ? "Taken" : "Available"}
          </span>
          {newYear && (
            <span className="flex-none rounded-full border-2 border-ink bg-sticker-pink px-2 py-px text-[10px] leading-4 font-extrabold tracking-wide">
              NEW YEAR
            </span>
          )}
        </span>
        <span className="truncate pt-1 text-[15px] leading-5 font-extrabold tracking-[-0.02em] sm:text-[17px] sm:leading-[22px]">
          {ROOM_TYPES[listing.room_type]}
        </span>
        <span className="truncate text-[13px] leading-[18px] font-semibold sm:text-sm">{placeLabel(listing)}</span>
        <span className="truncate text-xs leading-4 font-medium text-muted">{meta}</span>
        <span className="mt-auto pt-2.5">
          <span className={"flex flex-wrap items-baseline gap-x-1.5 text-lg leading-6 font-extrabold tracking-[-0.02em] sm:text-[22px] sm:leading-7 " + (taken ? "line-through" : "")}>
            {was && (
              <span className="text-[13px] font-extrabold whitespace-nowrap text-pink-700 line-through decoration-2 sm:text-sm">
                {formatNaira(was)}
              </span>
            )}
            {formatNaira(listing.price)}
            <span className="text-xs font-bold text-muted">
              {rentUnit(listing.rent_months)}
              {shared ? " · share" : ""}
            </span>
          </span>
          <span className="block truncate text-xs leading-4 font-bold text-muted">
            {!taken && total !== null
              ? `Total to move in ${formatNaira(total)}`
              : newYear
                ? `Discount till 7 Jan · Inspection ${formatNaira(listing.inspection_fee ?? 3000)}`
                : `Inspection ${formatNaira(listing.inspection_fee ?? 3000)}`}
          </span>
        </span>
      </span>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-2 flex-col gap-1.5 border-t-2 border-ink bg-white/95 px-3.5 py-2.5 opacity-0 transition-[opacity,transform] duration-200 sm:[@media(hover:hover)]:flex sm:[@media(hover:hover)]:group-hover:translate-y-0 sm:[@media(hover:hover)]:group-hover:opacity-100 motion-reduce:transition-none"
      >
        {extraAmenities.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {extraAmenities.map((a) => (
              <span key={a} className="rounded-full border-2 border-ink bg-brand-50 px-2 py-px text-[11px] leading-4 font-bold">
                {a}
              </span>
            ))}
          </span>
        )}
        <span className="flex items-center justify-between text-xs leading-4 font-extrabold">
          <span>
            {formatNaira(listing.price)}
            {rentUnit(listing.rent_months)}
            {!taken && total !== null ? ` · Total ${formatNaira(total)}` : ` · Inspection ${formatNaira(listing.inspection_fee ?? 3000)}`}
          </span>
          <span className="text-brand-700">Tap to view →</span>
        </span>
      </span>
    </Link>
  );
}

// Same store card; kept as a named export for search results.
export function LargeListingCard(props: { listing: PublicListing; index?: number }) {
  return <ListingCard {...props} />;
}

export function AgentAvatar({ name, photo, size = 24 }: { name: string; photo: string | null; size?: number }) {
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl(photo)}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className="flex-none rounded-full border-2 border-ink object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex flex-none items-center justify-center rounded-full border-2 border-ink bg-sticker-yellow font-extrabold text-ink"
      style={{ width: size, height: size, fontSize: size >= 40 ? 18 : 12 }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function ListingGrid({ listings }: { listings: PublicListing[]; large?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 min-[700px]:grid-cols-3 min-[700px]:gap-5">
      {listings.map((l, i) => (
        <ListingCard key={l.id} listing={l} index={i} />
      ))}
    </div>
  );
}
