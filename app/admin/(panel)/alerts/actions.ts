"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function setAlertActive(id: string, active: boolean) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("room_alerts")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("room alert update failed:", error.message);
  revalidatePath("/admin/alerts");
}
