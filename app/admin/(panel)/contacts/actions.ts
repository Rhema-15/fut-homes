"use server";

import { revalidatePath } from "next/cache";
import { upsertContact } from "@/lib/contacts";
import { createClient } from "@/lib/supabase/server";
import { secretClient } from "@/lib/supabase/admin";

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
