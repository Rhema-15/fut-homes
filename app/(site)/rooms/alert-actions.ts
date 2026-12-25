"use server";

import { after } from "next/server";
import { upsertContact } from "@/lib/contacts";
import { text } from "@/lib/form-utils";
import { isLocation } from "@/lib/locations";
import { ROOM_TYPES, isOneOf, normalizeWhatsapp } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { secretClient } from "@/lib/supabase/admin";

export type AlertMatch = { id: string; title: string; price: number; area: string | null };
export type AlertFormState = {
  error: string | null;
  done?: boolean;
  email?: string;
  matches?: AlertMatch[];
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// "Not seeing your room? Tell us what you want." No account: name,
// email, WhatsApp and the want. When a matching room is listed,
// lib/room-alerts emails them.
export async function submitRoomAlert(
  _prev: AlertFormState,
  formData: FormData,
): Promise<AlertFormState> {
  const name = text(formData, "name").slice(0, 120);
  const email = text(formData, "email").toLowerCase();
  const whatsapp = normalizeWhatsapp(text(formData, "whatsapp"));
  const locationRaw = text(formData, "location");
  const roomTypeRaw = text(formData, "room_type");
  const budgetDigits = text(formData, "max_budget").replace(/\D/g, "");
  const maxBudget = budgetDigits ? Number(budgetDigits) : null;

  if (!name) return { error: "Tell us your name." };
  if (!EMAIL_RE.test(email) || email.length > 160) {
    return { error: "Enter a correct email — that's where the alert goes." };
  }
  if (!whatsapp) return { error: "Enter your WhatsApp number, like 0803 123 4567." };
  const location = locationRaw && locationRaw !== "any" ? locationRaw : null;
  if (location && !isLocation(location)) return { error: "Pick an area from the list." };
  const roomType = roomTypeRaw && roomTypeRaw !== "any" ? roomTypeRaw : null;
  if (roomType && !isOneOf(ROOM_TYPES, roomType)) return { error: "Pick a room type from the list." };
  if (maxBudget !== null && (maxBudget <= 0 || maxBudget > 10_000_000)) {
    return { error: "Enter your highest budget, like 300000." };
  }

  const row = {
    name,
    email,
    whatsapp,
    location,
    room_type: roomType,
    max_budget: maxBudget,
    active: true,
  };

  try {
    const db = secretClient();
    // Same person, same want: refresh it instead of stacking duplicates.
    const { data: same, error: readError } = await db
      .from("room_alerts")
      .select("id, location, room_type, max_budget")
      .eq("email", email)
      .limit(20);
    if (readError) throw readError;
    const match = ((same ?? []) as { id: string; location: string | null; room_type: string | null; max_budget: number | null }[])
      .find((a) => a.location === location && a.room_type === roomType && a.max_budget === maxBudget);
    const { error } = match
      ? await db
          .from("room_alerts")
          .update({ ...row, updated_at: new Date().toISOString() })
          .eq("id", match.id)
      : await db.from("room_alerts").insert(row);
    if (error) throw error;
  } catch (e) {
    // SQL 021 not run yet, or no secret key: try the public insert
    // path (RLS allows anon insert), else point them to WhatsApp.
    try {
      const supabase = await createClient();
      const { error } = await supabase.from("room_alerts").insert(row);
      if (error) throw error;
    } catch {
      console.error("room alert save failed:", e instanceof Error ? e.message : e);
      return {
        error: "Alerts aren't open yet. Tell us on WhatsApp below and we'll message you when one comes up.",
      };
    }
  }

  after(async () => {
    await upsertContact({ name, email, whatsapp, tag: "room_seeker", source: "room_alert" });
  });

  // Already-listed rooms that fit the want: show them now, while the
  // alert stays on for future rooms (Rhema, 2026-12-25).
  let matches: AlertMatch[] = [];
  try {
    const { searchListings } = await import("@/lib/public-data");
    const found = await searchListings(
      {
        location,
        campus: null,
        area: null,
        type: roomType as never,
        max: maxBudget,
        sort: "near",
      },
      12,
    );
    matches = found
      .filter((r) => r.status === "available")
      .slice(0, 3)
      .map((r) => ({ id: r.id, title: r.title, price: r.price, area: r.area }));
  } catch {
    matches = [];
  }
  return { error: null, done: true, email, matches };
}

// Save a phone's push subscription against the seeker's email, so a
// matching room can buzz their phone as well as email them. Called
// from the "Want a phone buzz too?" button after they allow
// notifications. SQL 022 must have run; failure just means email only.
export async function savePushSubscription(input: {
  email: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<{ ok: boolean }> {
  const email = (input.email ?? "").trim().toLowerCase();
  const endpoint = (input.endpoint ?? "").trim();
  const p256dh = (input.p256dh ?? "").trim();
  const auth = (input.auth ?? "").trim();
  if (
    !EMAIL_RE.test(email) ||
    email.length > 160 ||
    !endpoint.startsWith("https://") ||
    endpoint.length > 1000 ||
    !p256dh ||
    p256dh.length > 300 ||
    !auth ||
    auth.length > 300
  ) {
    return { ok: false };
  }
  try {
    const db = secretClient();
    const { error } = await db.from("push_subscriptions").upsert(
      { email, endpoint, p256dh, auth, updated_at: new Date().toISOString() },
      { onConflict: "endpoint" },
    );
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    console.warn("push subscription save failed:", e instanceof Error ? e.message : e);
    return { ok: false };
  }
}
