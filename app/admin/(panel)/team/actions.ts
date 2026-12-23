"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentAdmin } from "@/lib/admin-role";

export type TeamResult = { error: string | null; done: string | null };

// Owner only: invite a sub-admin (listings/agents/photos, no payments).
// Supabase emails them a set-password link; revoking deletes their
// admins row, which locks the panel immediately.
export async function inviteSub(_prev: TeamResult, formData: FormData): Promise<TeamResult> {
  if ((await currentAdmin()).role !== "owner") return { error: "Only the owner can do this.", done: null };
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const label = String(formData.get("label") ?? "").trim().slice(0, 60) || null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email.", done: null };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: "https://www.fut-homes.name.ng/admin/login",
  });
  if (error || !data.user) return { error: error?.message ?? "Invite failed.", done: null };

  const supabase = await createClient();
  const { error: insertError } = await supabase
    .from("admins")
    .upsert({ user_id: data.user.id, email, label, role: "sub" }, { onConflict: "user_id" });
  if (insertError) return { error: insertError.message, done: null };

  revalidatePath("/admin/team");
  return { error: null, done: `Invited ${email} as sub-admin. They'll get an email to set their password.` };
}

export async function revokeSub(userId: string): Promise<void> {
  if ((await currentAdmin()).role !== "owner") return;
  const supabase = await createClient();
  const { data } = await supabase.from("admins").select("role").eq("user_id", userId).maybeSingle();
  if (data?.role === "owner") return; // never revoke the owner here
  await supabase.from("admins").delete().eq("user_id", userId);
  revalidatePath("/admin/team");
}
