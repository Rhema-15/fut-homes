"use server";

import { revalidatePath } from "next/cache";
import { upsertContact } from "@/lib/contacts";
import { createClient } from "@/lib/supabase/server";
import { secretClient } from "@/lib/supabase/admin";
import { normalizeWhatsapp } from "@/lib/options";
import type { ContactStatus } from "@/lib/contacts";

export async function setContactUnsubscribed(id: string, unsubscribed: boolean) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("contacts")
    .update({
      unsubscribed_at: unsubscribed ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) console.error("contact unsubscribe update failed:", error.message);
  revalidatePath("/admin/contacts");
}

// One-time import of people who already paid or applied for IT rooms,
// so the list starts with everyone we legitimately have.
export async function backfillContacts() {
  let db;
  try {
    db = secretClient();
  } catch {
    return;
  }
  const [{ data: payments }, { data: apps }] = await Promise.all([
    db
      .from("payments")
      .select("student_name, student_email, student_phone, kind")
      .eq("status", "paid")
      .limit(1000),
    db.from("it_applications").select("full_name, email, whatsapp").limit(1000),
  ]);
  for (const p of (payments ?? []) as {
    student_name: string;
    student_email: string;
    student_phone: string;
    kind: string;
  }[]) {
    await upsertContact({
      name: p.student_name,
      email: p.student_email,
      whatsapp: p.student_phone,
      tag: "payer",
      source: `payment:${p.kind}`,
    });
  }
  for (const a of (apps ?? []) as {
    full_name: string;
    email: string | null;
    whatsapp: string;
  }[]) {
    if (!a.email) continue;
    await upsertContact({
      name: a.full_name,
      email: a.email,
      whatsapp: a.whatsapp,
      tag: "it_owner",
      source: "it_application",
    });
  }
  revalidatePath("/admin/contacts");
}

// --- Contact Book ----------------------------------------------------
// Every person who messages FUT Homes goes in the book: name and
// WhatsApp number, a status, what they are looking for, when to
// follow up, and notes. Customer Support works the daily queue
// (unreplied + follow-ups due) from the top of the Contacts page.


const STATUSES: ContactStatus[] = ["unreplied", "follow_up", "looking", "done"];

function bookFields(formData: FormData) {
  const text = (k: string, max: number) =>
    String(formData.get(k) ?? "").trim().slice(0, max) || null;
  const statusRaw = String(formData.get("status") ?? "unreplied");
  const followUp = String(formData.get("follow_up_on") ?? "").trim();
  return {
    name: text("name", 120),
    whatsapp: normalizeWhatsapp(String(formData.get("whatsapp") ?? "")),
    email: text("email", 160)?.toLowerCase() ?? null,
    status: (STATUSES.includes(statusRaw as ContactStatus)
      ? statusRaw
      : "unreplied") as ContactStatus,
    looking_for: text("looking_for", 300),
    follow_up_on: /^\d{4}-\d{2}-\d{2}$/.test(followUp) ? followUp : null,
    notes: text("notes", 2000),
  };
}

export async function addContact(formData: FormData) {
  const fields = bookFields(formData);
  if (!fields.name || !fields.whatsapp) return;
  const supabase = await createClient();
  // Same number already in the book: update that record instead of
  // creating a duplicate.
  const { data: existing } = await supabase
    .from("contacts")
    .select("id")
    .eq("whatsapp", fields.whatsapp)
    .limit(1)
    .maybeSingle();
  if (existing) {
    await supabase
      .from("contacts")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", existing.id);
  } else {
    const { error } = await supabase.from("contacts").insert({
      ...fields,
      tags: ["whatsapp"],
      source: "contact_book",
    });
    if (error) console.error("contact book add failed:", error.message);
  }
  revalidatePath("/admin/contacts");
}

export async function updateContact(id: string, formData: FormData) {
  const fields = bookFields(formData);
  if (!fields.name || !fields.whatsapp) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("contacts")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("contact book update failed:", error.message);
  revalidatePath("/admin/contacts");
}

export async function setContactStatus(id: string, status: ContactStatus) {
  if (!STATUSES.includes(status)) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("contacts")
    .update({
      status,
      last_contacted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) console.error("contact status update failed:", error.message);
  revalidatePath("/admin/contacts");
}
