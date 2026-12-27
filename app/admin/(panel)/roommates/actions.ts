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
  const supabase = await createClient();
  const { error } = await supabase
    .from("roommate_applications")
    .update({ situation, lodge_name: situation === "has_room" && lodge ? lodge : null })
    .eq("id", id);
  if (error) {
    console.error("Roommate situation save failed:", error.message);
    // Columns arrive with migration 025; until Rhema runs it, say so
    // plainly instead of pretending the value saved.
    redirect("/admin/roommates?error=situation-sql");
  }
  revalidatePath("/admin/roommates");
  revalidatePath("/roommates");
}

export async function saveRoommateNote(id: string, formData: FormData) {
  const note = String(formData.get("admin_note") ?? "").trim().slice(0, 1000);
  const supabase = await createClient();
  const { error } = await supabase
    .from("roommate_applications")
    .update({ admin_note: note || null })
    .eq("id", id);
  if (error) console.error("Roommate note save failed:", error.message);
  revalidatePath("/admin/roommates");
}
