"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendReceiptEmail } from "@/lib/email";
import type { Payment } from "@/lib/payments";

export async function setAgentPaid(id: string, paid: boolean) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("payments")
    .update({ agent_paid_at: paid ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) console.error("setAgentPaid", error);
  revalidatePath("/admin/payments");
}

// Sends (or re-sends) the receipt email for one paid payment.
export async function emailReceipt(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("payments").select("*").eq("id", id).eq("status", "paid").maybeSingle();
  if (error) console.error("emailReceipt load", error);
  if (data && (await sendReceiptEmail(data as Payment))) {
    const { error: markError } = await supabase
      .from("payments")
      .update({ emailed_at: new Date().toISOString() })
      .eq("id", id);
    if (markError) console.error("emailReceipt mark emailed", markError);
  }
  revalidatePath("/admin/payments");
}
