"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { RoommateApplication, RoommateStatus } from "@/lib/roommates";
import { createClient } from "@/lib/supabase/server";

const STATUSES: RoommateStatus[] = ["new", "matched", "closed"];

async function loadApp(id: string): Promise<RoommateApplication | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("roommate_applications")
    .select("*")
    .eq("id", id)
    .maybeSingle<RoommateApplication>();
  return data ?? null;
}

// Mark matched / close / back to new. Going back to "new" (or closing)
// also unpairs the partner, so nobody is left matched to a closed or
// looking-again student.
export async function setRoommateStatus(id: string, status: string) {
  if (!STATUSES.includes(status as RoommateStatus)) return;
  const supabase = await createClient();
  const app = await loadApp(id);
  const { error } = await supabase
    .from("roommate_applications")
    .update({ status, matched_with: status === "matched" ? app?.matched_with ?? null : null })
    .eq("id", id);
  if (error) console.error("Roommate status update failed:", error.message);
  if (status !== "matched" && app?.matched_with) {
    const { error: partnerError } = await supabase
      .from("roommate_applications")
      .update({ status: "new", matched_with: null })
      .eq("id", app.matched_with)
      .eq("matched_with", id);
    if (partnerError) console.error("Roommate partner unpair failed:", partnerError.message);
  }
  revalidatePath("/admin/roommates");
  revalidatePath("/roommates");
}

// Pair two open applications: both become matched, each pointing at
// the other. Same-gender only, matching the public promise.
export async function pairRoommates(id: string, formData: FormData) {
  const partnerId = String(formData.get("partner_id") ?? "");
  if (!partnerId || partnerId === id) redirect("/admin/roommates?error=pair");
  const [app, partner] = await Promise.all([loadApp(id), loadApp(partnerId)]);
  if (!app || !partner || app.status !== "new" || partner.status !== "new" || app.gender !== partner.gender) {
    redirect("/admin/roommates?error=pair");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("roommate_applications")
    .update({ status: "matched", matched_with: partnerId })
    .eq("id", id)
    .eq("status", "new");
  if (error) {
    console.error("Roommate pairing failed:", error.message);
    redirect("/admin/roommates?error=pair");
  }
  const { error: partnerError } = await supabase
    .from("roommate_applications")
    .update({ status: "matched", matched_with: id })
    .eq("id", partnerId)
    .eq("status", "new");
  if (partnerError) {
    console.error("Roommate pairing (partner) failed:", partnerError.message);
    // Roll the first side back so the pair is never half-made.
    await supabase
      .from("roommate_applications")
      .update({ status: "new", matched_with: null })
      .eq("id", id);
    redirect("/admin/roommates?error=pair");
  }
  revalidatePath("/admin/roommates");
  revalidatePath("/roommates");
}

// Rhema can fill in has-room / needs-room (and lodge name) for
// students who applied before the form asked, or correct a mistake.
export async function saveRoommateSituation(id: string, formData: FormData) {
  const raw = String(formData.get("situation") ?? "");
  const situation = raw === "has_room" || raw === "needs_room" ? raw : null;
  const lodge = String(formData.get("lodge_name") ?? "").trim().slice(0, 120);
  const moveIn = String(formData.get("move_in_date") ?? "").trim();
  const stayRaw = String(formData.get("stay_months") ?? "").trim();
  const stayMonths = stayRaw ? Number(stayRaw) : null;
  const permission = formData.get("listing_permission") === "on";
  const flexible = formData.get("move_in_flexible") === "on";
  const { withFlexibleToken, withCardToken, publicCardState } = await import("@/lib/roommates");
  const existing = await loadApp(id);
  let adminNote = withFlexibleToken(existing?.admin_note ?? null, flexible);
  const cardState = existing ? publicCardState(existing) : null;
  if (existing && !existing.public_card_status && cardState && cardState.status !== "pending" && cardState.expiresAt) {
    adminNote = withCardToken(adminNote, cardState.status, cardState.expiresAt);
    adminNote = withFlexibleToken(adminNote, flexible);
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("roommate_applications")
    .update({
      situation,
      lodge_name: situation === "has_room" && lodge ? lodge : null,
      move_in_date: /^\d{4}-\d{2}-\d{2}$/.test(moveIn) ? moveIn : null,
      stay_months: stayMonths && stayMonths >= 1 && stayMonths <= 12 ? stayMonths : null,
      listing_permission: situation === "has_room" ? permission : false,
      admin_note: adminNote || null,
    })
    .eq("id", id);
  if (error) {
    console.error("Roommate situation save failed:", error.message);
    // Columns arrive with migrations 025/026; until Rhema runs it, say so
    // plainly instead of pretending the value saved.
    redirect("/admin/roommates?error=situation-sql");
  }
  revalidatePath("/admin/roommates");
  revalidatePath("/roommates");
}

export async function saveRoommateNote(id: string, formData: FormData) {
  const { publicCardState, withCardToken, withFlexibleToken, isFlexibleMoveIn } = await import("@/lib/roommates");
  const app = await loadApp(id);
  let note = String(formData.get("admin_note") ?? "").trim().slice(0, 1000);
  // Keep the pre-migration-027 card token if one is carrying approval.
  const state = app ? publicCardState(app) : null;
  if (app && !app.public_card_status && state && state.status !== "pending" && state.expiresAt) {
    note = withCardToken(note, state.status, state.expiresAt);
  }
  if (app) note = withFlexibleToken(note, isFlexibleMoveIn(app));
  const supabase = await createClient();
  const { error } = await supabase
    .from("roommate_applications")
    .update({ admin_note: note || null })
    .eq("id", id);
  if (error) console.error("Roommate note save failed:", error.message);
  revalidatePath("/admin/roommates");
}

// Turns a has-room application into a hidden draft listing, like IT
// rooms. Rhema's rule: no video = no site listing, and the student
// must have given listing permission. Draft stays hidden; Rhema
// checks it and publishes himself. Draft price already includes
// the standard ₦10,000 roommate markup on the owner's amount.
export async function makeRoommateListing(id: string) {
  const { ROOMMATE_MARKUP, listedSharePrice, makeListingBlocker, staySummary } =
    await import("@/lib/roommates");
  const { LOCATIONS, isLocation } = await import("@/lib/locations");
  const { formatNaira } = await import("@/lib/options");
  const app = await loadApp(id);
  if (!app) redirect("/admin/roommates?error=listing");
  if (app.listing_id) redirect(`/admin/listings/${app.listing_id}`);
  if (makeListingBlocker(app)) redirect("/admin/roommates?error=listing-blocked");

  const supabase = await createClient();
  let agentId: string | null = null;
  const { data: same } = await supabase.from("agents").select("id").eq("whatsapp", app.whatsapp).limit(1);
  if (same && same.length) {
    agentId = same[0].id;
  } else {
    const { data: agent, error: agentError } = await supabase
      .from("agents")
      .insert({
        name: `Roommate — ${app.name}`,
        whatsapp: app.whatsapp,
        long_time_poster: false,
        still_posting: false,
        students_confirmed: false,
        is_trusted: false,
        verification_level: "id_verified",
      })
      .select("id")
      .single();
    if (agentError || !agent) {
      console.error("Roommate agent create failed:", agentError?.message);
      redirect("/admin/roommates?error=listing");
    }
    agentId = agent.id;
  }

  const locationLabel = isLocation(app.location) ? LOCATIONS[app.location].label : app.location;
  const campus = app.location === "bosso" || app.location === "gidan_mangoro" ? "bosso" : "gidan_kwano";
  const stay = staySummary(app);
  const note = [
    `Roommate has-room application — student ${app.name} (${app.whatsapp})${app.level ? `, ${app.level}` : ""}.`,
    `Owner amount ${formatNaira(app.budget)} + ${formatNaira(ROOMMATE_MARKUP)} FUT Homes markup = ${formatNaira(listedSharePrice(app))} listed total for the share period (markup already included in price).`,
    stay ? `${stay}.` : null,
    app.lodge_name ? `Lodge: ${app.lodge_name}.` : null,
    "Listing permission given. Video supplied by student — check it matches the room before publishing.",
    app.notes ? `Student note: ${app.notes}` : null,
  ].filter(Boolean).join(" ");

  const { data: listing, error: listingError } = await supabase
    .from("listings")
    .insert({
      agent_id: agentId,
      title: `${app.gender === "female" ? "Female" : "Male"} roommate needed${app.lodge_name ? ` — ${app.lodge_name}` : ""}, ${locationLabel}`,
      room_type: "shared",
      campus,
      location: app.location,
      area: app.lodge_name,
      price: listedSharePrice(app),
      rent_months: app.stay_months,
      roommate_gender: app.gender,
      spaces_left: 1,
      description: app.notes,
      fees_note: stay ? `${stay}. Price is the total share for this period.` : null,
      video_path: app.video_path,
      admin_note: note,
      is_published: false,
      status: "available",
    })
    .select("id")
    .single();
  if (listingError || !listing) {
    console.error("Roommate listing draft failed:", listingError?.message);
    redirect("/admin/roommates?error=listing");
  }

  const { error: updateError } = await supabase
    .from("roommate_applications")
    .update({ listing_id: listing.id })
    .eq("id", id);
  if (updateError) console.error("Roommate listing link failed:", updateError.message);

  revalidatePath("/admin/roommates");
  redirect(`/admin/listings/${listing.id}`);
}

// Full admin edit of a roommate application / public card, including
// adding, replacing or removing the room video after the student
// sends it on WhatsApp. A roommate card is a listing, so admin edits
// it like one; if a listing draft already exists, its core fields
// (video, price, spaces, area, length) are kept in step.
export async function saveRoommateEdit(id: string, formData: FormData) {
  const {
    CLEANLINESS_OPTIONS,
    GENDERS,
    LEVELS,
    OCCUPANT_OPTIONS,
    ROOM_TYPE_PREFS,
    SLEEP_OPTIONS,
    SOCIAL_OPTIONS,
    STUDY_OPTIONS,
    incomingShare,
    listedSharePrice,
    publicCardState,
    spotsLeft,
    staySummary,
    withCardToken,
    withFlexibleToken,
  } = await import("@/lib/roommates");
  const { LOCATIONS, isLocation } = await import("@/lib/locations");
  const { isOneOf, normalizeWhatsapp } = await import("@/lib/options");

  const existing = await loadApp(id);
  if (!existing) redirect("/admin/roommates?error=edit");

  const text = (key: string) => String(formData.get(key) ?? "").trim();
  const digits = (key: string) => Number(text(key).replace(/\D/g, "")) || 0;

  const name = text("name").slice(0, 120);
  const whatsapp = normalizeWhatsapp(text("whatsapp"));
  const email = text("email").toLowerCase();
  const gender = text("gender");
  const level = text("level");
  const rawSituation = text("situation");
  const situation = rawSituation === "has_room" || rawSituation === "needs_room" ? rawSituation : null;
  const lodge = text("lodge_name").slice(0, 120);
  const location = text("location");
  const roomTypePref = text("room_type_pref");
  const totalRent = digits("total_rent");
  const occupants = digits("occupants");
  const alreadyOccupants = digits("already_occupants");
  const budgetInput = digits("budget");
  const moveIn = text("move_in_date");
  const stayMonths = digits("stay_months");
  const flexible = formData.get("move_in_flexible") === "on";
  const permission = formData.get("listing_permission") === "on";
  const sleep = text("sleep");
  const study = text("study");
  const cleanliness = text("cleanliness");
  const social = text("social");
  const notes = text("notes").slice(0, 1000);
  const videoPath = text("video_path");

  const budget =
    situation === "has_room" && totalRent > 0 && occupants > 0
      ? incomingShare(totalRent, occupants)
      : budgetInput;

  const invalid =
    name.length < 2 ||
    !whatsapp ||
    (email !== "" && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 160)) ||
    !isOneOf(GENDERS, gender) ||
    (level !== "" && !(LEVELS as readonly string[]).includes(level)) ||
    (location !== "anywhere" && !isLocation(location)) ||
    !isOneOf(ROOM_TYPE_PREFS, roomTypePref) ||
    !budget ||
    budget <= 0 ||
    budget > 5_000_000 ||
    (totalRent > 0 && !(OCCUPANT_OPTIONS as readonly number[]).includes(occupants)) ||
    (alreadyOccupants > 0 && (occupants === 0 || alreadyOccupants >= occupants)) ||
    (moveIn !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(moveIn)) ||
    (stayMonths !== 0 && (stayMonths < 1 || stayMonths > 12)) ||
    !isOneOf(SLEEP_OPTIONS, sleep) ||
    !isOneOf(STUDY_OPTIONS, study) ||
    !isOneOf(CLEANLINESS_OPTIONS, cleanliness) ||
    !isOneOf(SOCIAL_OPTIONS, social) ||
    (videoPath !== "" && !/^listings\/[\w-]+\.(mp4|webm|mov)$/.test(videoPath));
  if (invalid) redirect("/admin/roommates?error=edit");

  let adminNote = withFlexibleToken(existing.admin_note ?? null, flexible);
  const cardState = publicCardState(existing);
  if (!existing.public_card_status && cardState.status !== "pending" && cardState.expiresAt) {
    adminNote = withCardToken(adminNote, cardState.status, cardState.expiresAt);
    adminNote = withFlexibleToken(adminNote, flexible);
  }

  const updated: RoommateApplication = {
    ...existing,
    name,
    whatsapp: whatsapp!,
    email: email || null,
    gender: gender as "male" | "female",
    level: level || null,
    budget,
    location,
    room_type_pref: roomTypePref,
    sleep,
    study,
    cleanliness,
    social,
    notes: notes || null,
    situation,
    lodge_name: situation === "has_room" && lodge ? lodge : null,
    video_path: situation === "has_room" && videoPath ? videoPath : null,
    move_in_date: moveIn || null,
    stay_months: stayMonths || null,
    total_rent: situation === "has_room" && totalRent > 0 ? totalRent : null,
    occupants: situation === "has_room" && occupants > 0 ? occupants : null,
    already_occupants:
      situation === "has_room" && alreadyOccupants > 0 ? alreadyOccupants : null,
    listing_permission: situation === "has_room" ? permission : false,
    admin_note: adminNote || null,
  };

  const supabase = await createClient();
  const { error } = await supabase
    .from("roommate_applications")
    .update({
      name: updated.name,
      whatsapp: updated.whatsapp,
      email: updated.email,
      gender: updated.gender,
      level: updated.level,
      budget: updated.budget,
      location: updated.location,
      room_type_pref: updated.room_type_pref,
      sleep: updated.sleep,
      study: updated.study,
      cleanliness: updated.cleanliness,
      social: updated.social,
      notes: updated.notes,
      situation: updated.situation,
      lodge_name: updated.lodge_name,
      video_path: updated.video_path,
      move_in_date: updated.move_in_date,
      stay_months: updated.stay_months,
      total_rent: updated.total_rent,
      occupants: updated.occupants,
      already_occupants: updated.already_occupants,
      listing_permission: updated.listing_permission,
      admin_note: updated.admin_note,
    })
    .eq("id", id);
  if (error) {
    console.error("Roommate edit save failed:", error.message);
    redirect("/admin/roommates?error=edit");
  }

  // Keep an existing listing draft in step with the edited card.
  if (existing.listing_id && situation === "has_room") {
    const stay = staySummary(updated);
    const locationLabel = isLocation(location) ? LOCATIONS[location].label : location;
    const { error: listingError } = await supabase
      .from("listings")
      .update({
        title: `${gender === "female" ? "Female" : "Male"} roommate needed${lodge ? ` — ${lodge}` : ""}, ${locationLabel}`,
        location: isLocation(location) ? location : existing.location,
        area: lodge || null,
        price: listedSharePrice(updated),
        rent_months: stayMonths || null,
        roommate_gender: gender,
        spaces_left: spotsLeft(occupants, alreadyOccupants) ?? 1,
        description: notes || null,
        fees_note: stay ? `${stay}. Price is the total share for this period.` : null,
        video_path: updated.video_path,
      })
      .eq("id", existing.listing_id);
    if (listingError) console.error("Roommate listing sync failed:", listingError.message);
    revalidatePath(`/admin/listings/${existing.listing_id}`);
  }

  revalidatePath("/admin/roommates");
  revalidatePath("/roommates");
  redirect("/admin/roommates?saved=edit");
}

// Public card approve / hide / refresh (14-day expiry). Writes the
// migration-027 columns when they exist; before that, approval rides
// in a private admin_note token so the feature works without SQL.
export async function setPublicCard(id: string, action: string) {
  const { publicCardBlocker, publicCardExpiry, withCardToken } = await import("@/lib/roommates");
  const app = await loadApp(id);
  if (!app) redirect("/admin/roommates?error=card");
  if ((action === "approve" || action === "refresh") && publicCardBlocker(app)) {
    redirect("/admin/roommates?error=card-blocked");
  }
  const expires = publicCardExpiry();
  const status = action === "hide" ? "hidden" : "approved";
  const supabase = await createClient();
  const { error } = await supabase.from("roommate_applications").update({
    public_card_status: status,
    public_card_expires_at: status === "approved" ? expires : app.public_card_expires_at ?? null,
    public_card_refreshed_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) {
    const { error: tokenError } = await supabase.from("roommate_applications")
      .update({ admin_note: withCardToken(app.admin_note, status, expires) }).eq("id", id);
    if (tokenError) { console.error("Public card save failed:", tokenError.message); redirect("/admin/roommates?error=card"); }
  }
  revalidatePath("/admin/roommates"); revalidatePath("/roommates");
}
