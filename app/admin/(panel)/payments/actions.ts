"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function setAgentPaid(id: string, paid: boolean) {
  const supabase = await createClient();
  await supabase
    .from("payments")
    .update({ agent_paid_at: paid ? new Date().toISOString() : null })
    .eq("id", id);
  revalidatePath("/admin/payments");
}
