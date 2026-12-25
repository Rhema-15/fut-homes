import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { sendRoomAlertEmail } from "@/lib/email";
import { LOCATIONS, isLocation, whereLabel, type LocationId } from "@/lib/locations";
import { ROOM_TYPES, formatNaira, isOneOf, listingCode, rentUnit } from "@/lib/options";
import { secretClient } from "@/lib/supabase/admin";
import { sendPushToEmails } from "@/lib/push";

// Room alerts: seekers say what they want; when a matching room is
// published they get one email about it. No signups. Matching mirrors
// location search exactly: location only, never nearest campus.

export type RoomAlert = {
  id: string;
  name: string | null;
  email: string;
  whatsapp: string | null;
  location: string | null;
  room_type: string | null;
  max_budget: number | null;
  active: boolean;
  last_notified_listing_id: string | null;
  last_notified_at: string | null;
  created_at: string;
  updated_at: string;
};

// "Self-contain in GK, up to ₦300,000" — for admin and emails.
export function alertWantLabel(a: Pick<RoomAlert, "location" | "room_type" | "max_budget">): string {
  const type = a.room_type && isOneOf(ROOM_TYPES, a.room_type) ? ROOM_TYPES[a.room_type] : "Any room";
  const where = isLocation(a.location) ? ` in ${LOCATIONS[a.location].full}` : " anywhere near FUT";
  const budget = a.max_budget ? `, up to ${formatNaira(a.max_budget)}` : "";
  return `${type}${where}${budget}`;
}

// --- Stop-alerts links ---------------------------------------------------
// Same HMAC scheme as contacts unsubscribe, different purpose string so
// the two links can't be swapped.

function alertSecret(): string | null {
  return process.env.CONTACTS_SECRET || process.env.SUPABASE_SECRET_KEY || null;
}

export function stopAlertsToken(email: string): string | null {
  const secret = alertSecret();
  if (!secret) return null;
  return createHmac("sha256", secret)
    .update(`stop-alerts:${email.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyStopAlertsToken(email: string, token: string): boolean {
  const expected = stopAlertsToken(email);
  if (!expected || token.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

export function stopAlertsUrl(email: string): string | null {
  const token = stopAlertsToken(email);
  if (!token) return null;
  return `https://fut-homes.name.ng/alerts/stop?e=${encodeURIComponent(email.trim().toLowerCase())}&t=${token}`;
}

// --- Matching ------------------------------------------------------------

type AlertListing = {
  id: string;
  title: string;
  room_type: string | null;
  area: string | null;
  location: string | null;
  price: number | null;
  rent_months: number | null;
  inspection_fee: number | null;
  status: string;
  is_published: boolean;
};

// The listing's location for matching. Older listings may lack the
// location tag; then their area text stands in, exactly like search
// (lib/public-data.ts). Nearest campus is never used.
export function listingLocation(l: Pick<AlertListing, "location" | "area">): LocationId | null {
  if (isLocation(l.location)) return l.location;
  const area = (l.area ?? "").toLowerCase();
  if (!area) return null;
  if (/talba|kff|front of school|gidan kwano/.test(area)) return "gk";
  for (const id of Object.keys(LOCATIONS) as LocationId[]) {
    if (id === "gk") continue;
    if (area.includes(LOCATIONS[id].label.toLowerCase())) return id;
  }
  return null;
}

const MAX_SENDS_PER_PUBLISH = 200;

// Called after a listing is published (Show on site, saved published,
// created published). Emails every active seeker whose want matches,
// once per seeker per room. Never throws: publishing must not break
// if SQL 021 hasn't run or Resend is down.
export async function notifyRoomAlerts(listingId: string): Promise<void> {
  try {
    const db = secretClient();

    let { data: listing, error } = await db
      .from("listings")
      .select("id, title, room_type, area, location, price, rent_months, inspection_fee, status, is_published")
      .eq("id", listingId)
      .maybeSingle();
    if (error?.code === "42703" || error?.code === "PGRST204") {
      // Older database without location/rent_months/inspection_fee.
      ({ data: listing, error } = await db
        .from("listings")
        .select("id, title, room_type, area, price, status, is_published")
        .eq("id", listingId)
        .maybeSingle());
    }
    if (error || !listing) {
      if (error) console.warn("room alerts: listing lookup failed:", error.message);
      return;
    }
    const room = listing as AlertListing;
    if (!room.is_published || room.status !== "available" || !room.price) return;

    const loc = listingLocation(room);
    let query = db.from("room_alerts").select("*").eq("active", true);
    // Location: seeker wants anywhere, or this room's location. If the
    // room's location is unknown, only anywhere-seekers match.
    query = loc ? query.or(`location.is.null,location.eq.${loc}`) : query.is("location", null);
    query = room.room_type
      ? query.or(`room_type.is.null,room_type.eq.${room.room_type}`)
      : query.is("room_type", null);
    query = query.or(`max_budget.is.null,max_budget.gte.${room.price}`);
    const { data: alerts, error: alertError } = await query
      .order("created_at", { ascending: true })
      .limit(MAX_SENDS_PER_PUBLISH);
    if (alertError) {
      // Table missing (021 not run) or transient: stay quiet.
      console.warn("room alerts skipped:", alertError.code ?? alertError.message);
      return;
    }
    const seekers = ((alerts ?? []) as RoomAlert[]).filter(
      (a) => a.last_notified_listing_id !== room.id,
    );
    if (!seekers.length) return;

    // Drop anyone already emailed about this room (re-publish/re-save).
    const { data: sentRows } = await db
      .from("room_alert_sends")
      .select("alert_id")
      .eq("listing_id", room.id)
      .in("alert_id", seekers.map((a) => a.id));
    const alreadySent = new Set(((sentRows ?? []) as { alert_id: string }[]).map((r) => r.alert_id));
    const todo = seekers.filter((a) => !alreadySent.has(a.id));
    if (!todo.length) return;

    const link = `https://fut-homes.name.ng/r/${listingCode(room.id)}`;
    const place = whereLabel(loc, room.area);
    let sent = 0;
    let failed = 0;
    // Small batches so a popular room doesn't hammer Resend.
    for (let i = 0; i < todo.length; i += 10) {
      const batch = todo.slice(i, i + 10);
      const results = await Promise.all(
        batch.map(async (alert) => {
          const ok = await sendRoomAlertEmail({
            to: alert.email,
            name: alert.name,
            want: alertWantLabel(alert),
            title: room.title,
            place,
            priceLabel: `${formatNaira(room.price!)}${rentUnit(room.rent_months, true)}`,
            inspectionFee: room.inspection_fee ?? null,
            link,
            stopUrl: stopAlertsUrl(alert.email),
          });
          if (ok) {
            const now = new Date().toISOString();
            await db.from("room_alert_sends").insert({ alert_id: alert.id, listing_id: room.id });
            await db
              .from("room_alerts")
              .update({ last_notified_listing_id: room.id, last_notified_at: now, updated_at: now })
              .eq("id", alert.id);
          }
          return ok;
        }),
      );
      sent += results.filter(Boolean).length;
      failed += results.filter((r) => !r).length;
    }
    console.log(`room alerts for ${listingCode(room.id)}: ${sent} sent, ${failed} failed`);

    // Phone buzz for seekers who allowed notifications. Same matched
    // list, same once-per-room rule (todo already excludes anyone
    // notified about this room). Never breaks publish or email.
    const typeLabel =
      room.room_type && isOneOf(ROOM_TYPES, room.room_type) ? ROOM_TYPES[room.room_type] : "Room";
    const push = await sendPushToEmails(
      todo.map((a) => a.email),
      {
        title: "New room for you",
        body: `${typeLabel} in ${place} — ${formatNaira(room.price!)}${rentUnit(room.rent_months, true)}. Tap to see it.`,
        url: link,
        tag: `room-${listingCode(room.id)}`,
      },
    );
    if (push.sent || push.failed) {
      console.log(`room alert push for ${listingCode(room.id)}: ${push.sent} sent, ${push.failed} failed`);
    }
  } catch (e) {
    console.warn("room alerts skipped:", e instanceof Error ? e.message : e);
  }
}
