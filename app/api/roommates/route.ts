import { NextResponse, after } from "next/server";
import { isLocation, LOCATIONS } from "@/lib/locations";
import { formatNaira, isOneOf, normalizeWhatsapp } from "@/lib/options";
import {
  CLEANLINESS_OPTIONS,
  GENDERS,
  LEVELS,
  ROOM_TYPE_PREFS,
  SITUATIONS,
  SLEEP_OPTIONS,
  SOCIAL_OPTIONS,
  STAY_MONTH_OPTIONS,
  STUDY_OPTIONS,
  formatStayDate,
  stayEndDate,
  ROOMMATE_MARKUP,
  OCCUPANT_OPTIONS,
  incomingShare,
  stayLabel,
} from "@/lib/roommates";
import { createClient } from "@/lib/supabase/server";
import { secretClient } from "@/lib/supabase/admin";

// Roommate application submit. The form posts JSON here; we validate,
// save to roommate_applications, then (after responding) alert FUT
// Homes, confirm to the student if they gave an email, and add them
// to the contacts list.

// Basic rate limit: 5 applications per IP per hour. In-memory, so it
// resets when the server restarts — enough to stop casual spam; the
// database checks and admin review catch the rest.
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: "Too many applications from this connection. Please wait a while, or message us on WhatsApp." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const name = str(body.name);
  const whatsapp = normalizeWhatsapp(str(body.whatsapp));
  const email = str(body.email).toLowerCase();
  const gender = str(body.gender);
  const level = str(body.level);
  const budgetDigits = str(body.budget).replace(/\D/g, "");
  const totalRentDigits = str(body.total_rent).replace(/\D/g, "");
  const totalRent = totalRentDigits ? Number(totalRentDigits) : 0;
  const occupants = Number(str(body.occupants));
  const alreadyOccupants = Number(str(body.already_occupants));
  // Has-room price is derived server-side: incoming share =
  // total rent / occupants. Never trust a client-sent share.
  const budget =
    str(body.situation) === "has_room" && totalRent > 0 && (OCCUPANT_OPTIONS as readonly number[]).includes(occupants)
      ? incomingShare(totalRent, occupants)
      : budgetDigits
        ? Number(budgetDigits)
        : 0;
  const location = str(body.location);
  const roomTypePref = str(body.room_type_pref) || "any";
  const sleep = str(body.sleep);
  const study = str(body.study);
  const cleanliness = str(body.cleanliness);
  const social = str(body.social);
  const notes = str(body.notes);
  const situation = str(body.situation);
  const lodgeName = str(body.lodge_name);
  const videoPath = str(body.video_path);
  const consent = body.consent === true;
  const moveInDate = str(body.move_in_date);
  const stayMonths = Number(str(body.stay_months));
  const listingPermission = body.listing_permission === true;
  const moveInFlexible = body.move_in_flexible === true;

  const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
  if (name.length < 2) return bad("Enter your name.");
  if (!whatsapp) return bad("Enter a valid WhatsApp number, like 0803 123 4567.");
  if (email && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 160)) {
    return bad("That email does not look right. Fix it, or leave it blank.");
  }
  if (!isOneOf(SITUATIONS, situation)) {
    return bad("Tell us first: do you have a room, or do you need a room and a roommate?");
  }
  if (situation === "has_room" && lodgeName.length < 2) {
    return bad("Enter the name of your lodge, so we can tell a matched student where the room is.");
  }
  if (situation === "has_room" && location === "anywhere") {
    return bad("Pick the area your room is in.");
  }
  if (situation === "has_room" && roomTypePref === "any") {
    return bad("Pick the type of room you have.");
  }
  if (videoPath && !/^listings\/[\w-]+\.(mp4|webm|mov)$/.test(videoPath)) {
    return bad("That video did not upload properly. Remove it and try again, or submit without a video.");
  }
  if (!isOneOf(GENDERS, gender)) return bad("Tell us if you are male or female — matching is same-gender.");
  if (level && !(LEVELS as readonly string[]).includes(level)) return bad("Pick your level, or leave it blank.");
  if (situation === "has_room" && (!totalRent || totalRent <= 0 || !(OCCUPANT_OPTIONS as readonly number[]).includes(occupants))) {
    return bad("Enter the total rent for the whole room and how many people will share it.");
  }
  if (
    situation === "has_room" &&
    (!Number.isInteger(alreadyOccupants) || alreadyOccupants < 1 || alreadyOccupants >= occupants)
  ) {
    return bad("Tell us how many people are already in the room, including you — it must leave at least one spot open.");
  }
  if (!budget || budget <= 0) {
    return bad("Enter the maximum you can pay for your own share, total for the period.");
  }
  if (budget > 5_000_000) return bad("That budget looks too high for one share. Check it and try again.");
  if (location !== "anywhere" && !isLocation(location)) return bad("Pick your preferred area, or Anywhere.");
  if (!isOneOf(ROOM_TYPE_PREFS, roomTypePref)) return bad("Pick the kind of room you want to share.");
  if (!isOneOf(SLEEP_OPTIONS, sleep)) return bad("Tell us your sleep style.");
  if (!isOneOf(STUDY_OPTIONS, study)) return bad("Tell us your study style.");
  if (!isOneOf(CLEANLINESS_OPTIONS, cleanliness)) return bad("Tell us your cleanliness style.");
  if (!isOneOf(SOCIAL_OPTIONS, social)) return bad("Tell us your social style.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(moveInDate) || Number.isNaN(Date.parse(moveInDate))) {
    return bad(situation === "has_room" ? "Pick the date your roommate can move in." : "Pick the earliest date you can move in.");
  }
  if (!(STAY_MONTH_OPTIONS as readonly number[]).includes(stayMonths)) {
    return bad("Pick how long the share covers, in months.");
  }
  if (!consent) {
    return bad("Please tick the box so we can contact you and introduce you to a matched student.");
  }

  const row = {
    situation,
    lodge_name: situation === "has_room" ? lodgeName.slice(0, 120) : null,
    video_path: situation === "has_room" && videoPath ? videoPath : null,
    move_in_date: moveInDate,
    stay_months: stayMonths,
    listing_permission: situation === "has_room" ? listingPermission : false,
    name: name.slice(0, 120),
    whatsapp,
    email: email || null,
    gender,
    level: level || null,
    budget,
    total_rent: situation === "has_room" ? totalRent : null,
    occupants: situation === "has_room" ? occupants : null,
    already_occupants: situation === "has_room" ? alreadyOccupants : null,
    location,
    room_type_pref: roomTypePref,
    sleep,
    study,
    cleanliness,
    social,
    notes: notes ? notes.slice(0, 1000) : null,
    admin_note: moveInFlexible ? "[MOVEIN:flexible]" : null,
  };

  // Server insert (secret client) so we get the new id back; falls
  // back to the public insert-only policy if unavailable.
  let db;
  try {
    db = secretClient();
  } catch {
    db = await createClient();
  }
  let { error } = await db.from("roommate_applications").insert(row);
  // Migrations 025/026 not run yet (situation/lodge/video/length columns missing):
  // save anyway, with the situation written into the note, so no
  // application is lost and admin can still see has-room vs needs-room.
  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    const legacyRow: Record<string, unknown> = { ...row };
    delete legacyRow.situation;
    delete legacyRow.lodge_name;
    delete legacyRow.video_path;
    delete legacyRow.move_in_date;
    delete legacyRow.stay_months;
    delete legacyRow.listing_permission;
    delete legacyRow.total_rent;
    delete legacyRow.occupants;
    delete legacyRow.already_occupants;
    const tag =
      situation === "has_room"
        ? `[HAS ROOM${lodgeName ? ` · ${lodgeName.slice(0, 120)}` : ""} · move in ${moveInDate} · ${stayMonths} months${listingPermission ? " · listing permission yes" : ""}${videoPath ? " · video sent" : " · no video yet"}]`
        : `[NEEDS ROOM · move in ${moveInDate} · ${stayMonths} months]`;
    const retry = await db.from("roommate_applications").insert({
      ...legacyRow,
      notes: [tag, row.notes].filter(Boolean).join(" ").slice(0, 1000),
    });
    error = retry.error;
  }
  if (error) {
    console.error("Roommate application insert failed:", error.code, error.message);
    // Table not created yet (migration 023 not run): stay friendly.
    if (error.code === "42P01" || error.code === "PGRST205" || /roommate_applications/.test(error.message)) {
      return NextResponse.json(
        {
          error:
            "Roommate matching is not open just yet. Please message us on WhatsApp and we will take your details there.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Your application could not be sent. Check your connection and try again." },
      { status: 500 },
    );
  }

  const locationLabel = location === "anywhere" ? "Anywhere" : LOCATIONS[location].full;
  const summary =
    situation === "has_room"
      ? `HAS ROOM · ${lodgeName} · ${GENDERS[gender]}${level ? ` · ${level}` : ""} · total rent ${formatNaira(totalRent)} shared by ${occupants} · ${alreadyOccupants} already in the room · ${occupants - alreadyOccupants} spot${occupants - alreadyOccupants > 1 ? "s" : ""} left · incoming share ${formatNaira(budget)} + ${formatNaira(ROOMMATE_MARKUP)} markup = ${formatNaira(budget + ROOMMATE_MARKUP)} listed · ${moveInFlexible ? "move in on resumption, exact date to confirm" : `move in ${formatStayDate(moveInDate)}`} · ${stayLabel(stayMonths)}${moveInFlexible ? "" : ` · ends ${formatStayDate(stayEndDate(moveInDate, stayMonths))}`} · ${locationLabel} · ${ROOM_TYPE_PREFS[roomTypePref]}${listingPermission ? " · listing permission yes" : ""}${videoPath ? " · video added" : " · no video yet"}`
      : `NEEDS ROOM · ${GENDERS[gender]}${level ? ` · ${level}` : ""} · ${formatNaira(budget)} total share · ${moveInFlexible ? "move in on resumption, exact date to confirm" : `move in ${formatStayDate(moveInDate)}`} · ${stayLabel(stayMonths)} · ${locationLabel} · ${ROOM_TYPE_PREFS[roomTypePref]}`;
  after(async () => {
    const { sendAdminRoommateAlert, sendRoommateConfirmation } = await import("@/lib/email");
    const { upsertContact } = await import("@/lib/contacts");
    await Promise.all([
      sendAdminRoommateAlert({ name, whatsapp, email: email || null, summary, notes: row.notes }),
      email ? sendRoommateConfirmation({ to: email, name, summary }) : Promise.resolve(false),
      // Contacts are keyed by email, so this only lands when one was given.
      upsertContact({ name, email: email || null, whatsapp, tag: "roommate-seeker", source: "roommate-form" }),
    ]);
  });

  return NextResponse.json({ ok: true });
}
