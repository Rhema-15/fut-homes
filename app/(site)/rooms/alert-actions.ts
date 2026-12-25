"use server";

import { after } from "next/server";
import { upsertContact } from "@/lib/contacts";
import { text } from "@/lib/form-utils";
import { isLocation } from "@/lib/locations";
import { ROOM_TYPES, isOneOf, normalizeWhatsapp } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { secretClient } from "@/lib/supabase/admin";

export type AlertFormState = { error: string | null; done?: boolean };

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
  return { error: null, done: true };
}
