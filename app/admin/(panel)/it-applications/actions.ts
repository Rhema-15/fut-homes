"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formatItDate, type ItApplication, type ItApplicationStatus } from "@/lib/it-rooms";
import { LOCATIONS, isLocation } from "@/lib/locations";
import { ROOM_TYPES, formatNaira, isOneOf } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";

const STATUSES: ItApplicationStatus[] = ["new", "approved", "rejected", "listed"];

export async function setItStatus(id: string, status: string) {
  if (!STATUSES.includes(status as ItApplicationStatus)) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("it_applications")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("IT application status update failed:", error.message);
  revalidatePath("/admin/it-applications");
}

// Turns an application into a hidden draft listing. The owner is a
// student, not an agent, so they get an agent record ("IT student —
// name", no badge ticks) — listings need an agent to publish, and the
// student's WhatsApp is who inspections/payment go through. Rhema adds
// his markup to the price, checks everything, then publishes.
export async function createItListingDraft(id: string) {
  const supabase = await createClient();
  const { data: app, error: appError } = await supabase
    .from("it_applications")
    .select("*")
    .eq("id", id)
    .single<ItApplication>();
  if (appError || !app) {
    console.error("IT application load failed:", appError?.message);
    redirect("/admin/it-applications?error=load");
  }
  if (app.listing_id) redirect(`/admin/listings/${app.listing_id}`);

  // Reuse an agent record with the same WhatsApp number if one exists.
  let agentId: string | null = null;
  const { data: same } = await supabase.from("agents").select("id").eq("whatsapp", app.whatsapp).limit(1);
  if (same && same.length) {
    agentId = same[0].id;
  } else {
    const { data: agent, error: agentError } = await supabase
      .from("agents")
      .insert({
        name: `IT student — ${app.full_name}`,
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
      console.error("IT agent create failed:", agentError?.message);
      redirect("/admin/it-applications?error=agent");
    }
    agentId = agent.id;
  }

  const typeLabel = isOneOf(ROOM_TYPES, app.room_type) ? ROOM_TYPES[app.room_type] : "Room";
  const locationLabel = isLocation(app.location) ? LOCATIONS[app.location].label : app.location;
  // Nearest campus is only a display/search helper; location stays the
  // real place. GK-side locations are nearer GK, Bosso nearer Bosso.
  const campus = app.location === "bosso" || app.location === "gidan_mangoro" ? "bosso" : "gidan_kwano";
  const note = [
    `IT room application — owner ${app.full_name} (${app.whatsapp}).`,
    `Owner wants ${formatNaira(app.price_6_months)} for 6 months: add markup before publishing.`,
    `Available ${formatItDate(app.available_from)} to ${formatItDate(app.available_till)}.`,
    app.caretaker_permission === "yes"
      ? "Caretaker/landlord has agreed."
      : "Caretaker/landlord NOT asked yet — confirm before publishing.",
    app.belongings === "moved_out" ? "Belongings moved out." : "Belongings in a locked corner.",
    app.lodge_name ? `Lodge: ${app.lodge_name}.` : null,
    app.level_department ? `Owner: ${app.level_department}.` : null,
    app.notes ? `Owner note: ${app.notes}` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const { data: listing, error: listingError } = await supabase
    .from("listings")
    .insert({
      agent_id: agentId,
      title: `${typeLabel} in ${app.area} (6 months, IT)`,
      room_type: app.room_type,
      campus,
      location: app.location,
      area: app.area,
      price: app.price_6_months,
      rent_months: 6,
      amenities: app.amenities ?? [],
      description: app.notes,
      fees_note: `Available ${formatItDate(app.available_from)} to ${formatItDate(app.available_till)} (${locationLabel}). 6-month IT stay.`,
      video_path: app.video_path,
      video_seconds: app.video_seconds,
      admin_note: note,
      is_published: false,
      status: "available",
    })
    .select("id")
    .single();
  if (listingError || !listing) {
    console.error("IT listing draft failed:", listingError?.message);
    redirect("/admin/it-applications?error=listing");
  }

  if (app.photo_paths?.length) {
    const { error: photoError } = await supabase
      .from("listing_photos")
      .insert(app.photo_paths.map((path, position) => ({ listing_id: listing.id, path, position })));
    if (photoError) {
      console.error("IT listing photos failed:", photoError.message);
      await supabase.from("listings").delete().eq("id", listing.id);
      redirect("/admin/it-applications?error=photos");
    }
  }

  const { error: updateError } = await supabase
    .from("it_applications")
    .update({ status: "listed", listing_id: listing.id, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (updateError) console.error("IT application listed update failed:", updateError.message);

  revalidatePath("/admin/it-applications");
  redirect(`/admin/listings/${listing.id}`);
}
