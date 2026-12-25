"use server";

import { randomUUID } from "crypto";
import { after } from "next/server";
import { cleanAmenities } from "@/lib/amenities";
import { text } from "@/lib/form-utils";
import { isLocation } from "@/lib/locations";
import { ROOM_TYPES, isOneOf, normalizeWhatsapp } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { secretClient } from "@/lib/supabase/admin";

export type ItFormState = { error: string | null; done?: boolean };

// Public photo/video upload without opening storage to everyone: the
// server hands out one-time signed upload URLs for paths it chooses
// (listings/<uuid>.<ext>), the browser uploads straight to Storage.
// Bucket rules still apply (photos ≤5MB image only, videos ≤25MB).
export async function itUploadUrls(
  kinds: { bucket: "photos" | "videos"; extension: string }[],
): Promise<{ path: string; token: string }[] | { error: string }> {
  if (!Array.isArray(kinds) || kinds.length === 0 || kinds.length > 9) {
    return { error: "Too many files. Add up to 8 photos and 1 video." };
  }
  let supabase;
  try {
    supabase = secretClient();
  } catch {
    return { error: "Uploads are not switched on yet. Message us on WhatsApp instead." };
  }
  const out: { path: string; token: string }[] = [];
  for (const k of kinds) {
    const okPhoto = k.bucket === "photos" && ["webp", "jpg"].includes(k.extension);
    const okVideo = k.bucket === "videos" && ["mp4", "webm", "mov"].includes(k.extension);
    if (!okPhoto && !okVideo) return { error: "That file type is not supported. Use photos or an MP4 video." };
    const path = `listings/${randomUUID()}.${k.extension}`;
    const { data, error } = await supabase.storage.from(k.bucket).createSignedUploadUrl(path);
    if (error || !data) {
      console.error("IT upload URL failed:", error?.message);
      return { error: "Photo upload could not start. Check your connection and try again." };
    }
    out.push({ path: data.path, token: data.token });
  }
  return out;
}

const PHOTO_PATH = /^listings\/[\w-]+\.(jpg|webp)$/;
const VIDEO_PATH = /^listings\/[\w-]+\.(mp4|webm|mov)$/;

function dateOk(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
}

export async function submitItApplication(
  _prev: ItFormState,
  formData: FormData,
): Promise<ItFormState> {
  const fullName = text(formData, "full_name");
  const email = text(formData, "email").toLowerCase();
  const whatsapp = normalizeWhatsapp(text(formData, "whatsapp"));
  const levelDepartment = text(formData, "level_department");
  const roomType = text(formData, "room_type");
  const location = text(formData, "location");
  const area = text(formData, "area");
  const lodgeName = text(formData, "lodge_name");
  const priceDigits = text(formData, "price_6_months").replace(/\D/g, "");
  const price = priceDigits ? Number(priceDigits) : 0;
  const from = text(formData, "available_from");
  const till = text(formData, "available_till");
  const amenities = cleanAmenities(formData.getAll("amenities"));
  const caretaker = text(formData, "caretaker_permission");
  const belongings = text(formData, "belongings");
  const notes = text(formData, "notes");
  const videoPath = text(formData, "video_path");
  const videoSeconds = Number(text(formData, "video_seconds").replace(/\D/g, ""));

  let photos: string[] = [];
  try {
    const raw: unknown = JSON.parse(String(formData.get("photo_paths") ?? "[]"));
    if (Array.isArray(raw)) {
      photos = raw.filter((p): p is string => typeof p === "string" && PHOTO_PATH.test(p)).slice(0, 8);
    }
  } catch {
    photos = [];
  }

  if (fullName.length < 2) return { error: "Enter your full name." };
  if (!whatsapp) return { error: "Enter a valid WhatsApp number, like 0803 123 4567." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 160) {
    return { error: "Enter a valid email address. We email you about your room." };
  }
  if (!isOneOf(ROOM_TYPES, roomType)) return { error: "Pick your room type." };
  if (!isLocation(location)) return { error: "Pick where the room is (location)." };
  if (area.length < 2) return { error: "Enter the area, for example Talba Road." };
  if (!price || price <= 0) return { error: "Enter your price for the 6 months." };
  if (price > 5_000_000) return { error: "That price looks too high for 6 months. Check it and try again." };
  if (!dateOk(from) || !dateOk(till)) return { error: "Pick the dates the room is available from and till." };
  // No past start dates (today in Minna). No cap on how far till can be.
  const todayLagos = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  if (from < todayLagos) {
    return { error: "The available-from date cannot be in the past. Slide it to today or later." };
  }
  if (till <= from) return { error: "The till date must be after the from date." };
  if (!["yes", "not_yet"].includes(caretaker)) {
    return { error: "Tell us if your caretaker or landlord has agreed." };
  }
  if (!["moved_out", "locked_corner"].includes(belongings)) {
    return { error: "Tell us what happens to your belongings." };
  }
  if (photos.length === 0) {
    return { error: "Add at least one photo of the room (or a video, and we will pull photos from it)." };
  }
  if (videoPath && !VIDEO_PATH.test(videoPath)) return { error: "That video did not upload properly. Try again." };

  const row = {
    full_name: fullName.slice(0, 120),
    whatsapp,
    level_department: levelDepartment ? levelDepartment.slice(0, 120) : null,
    room_type: roomType,
    location,
    area: area.slice(0, 120),
    lodge_name: lodgeName ? lodgeName.slice(0, 120) : null,
    price_6_months: price,
    available_from: from,
    available_till: till,
    amenities,
    caretaker_permission: caretaker as "yes" | "not_yet",
    belongings: belongings as "moved_out" | "locked_corner",
    notes: notes ? notes.slice(0, 1000) : null,
    photo_paths: photos,
    video_path: videoPath || null,
    video_seconds: videoPath && videoSeconds > 0 ? videoSeconds : null,
  };
  // Server insert (secret client) so we get the new id back for the
  // notification flags; falls back to the public insert if unavailable.
  let db;
  try {
    db = secretClient();
  } catch {
    db = await createClient();
  }
  let { data: inserted, error } = await db
    .from("it_applications")
    .insert({ ...row, email })
    .select("id")
    .maybeSingle();
  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    // Migration 019 not run yet: keep the email in the notes so it is
    // not lost, and still send the received email below.
    console.warn("it_applications.email missing; saved in notes. Run SQL 019.");
    ({ data: inserted, error } = await db
      .from("it_applications")
      .insert({ ...row, notes: [row.notes, `Email: ${email}`].filter(Boolean).join(" · ") })
      .select("id")
      .maybeSingle());
  }

  if (error) {
    console.error("IT application insert failed:", error.code, error.message);
    // Table not created yet (migration 018 not run): stay friendly.
    if (error.code === "42P01" || error.code === "PGRST205" || /it_applications/.test(error.message)) {
      return {
        error:
          "Applications are not open just yet. Please message us on WhatsApp and we will take your details there.",
      };
    }
    return { error: "Your application could not be sent. Check your connection and try again." };
  }
  // Received email to the owner + alert to FUT Homes, after responding.
  const app = {
    id: (inserted as { id?: string } | null)?.id ?? "",
    ...row,
    email,
    status: "new" as const,
    listing_id: null,
    created_at: new Date().toISOString(),
  };
  after(async () => {
    const { sendAdminItApplicationAlert } = await import("@/lib/email");
    const { notifyItOwner } = await import("@/lib/it-notify");
    const { upsertContact } = await import("@/lib/contacts");
    await Promise.all([
      notifyItOwner(app, "received"),
      sendAdminItApplicationAlert(app),
      upsertContact({
        name: fullName,
        email,
        whatsapp,
        tag: "it_owner",
        source: "it_application",
      }),
    ]);
  });
  return { error: null, done: true };
}
