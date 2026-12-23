import { createClient } from "@/lib/supabase/server";

export type AdminRole = "owner" | "sub";

// Role of the signed-in admin. Before migration 017 runs, everyone in
// the admins table is treated as owner (today's behaviour).
export async function currentAdmin(): Promise<{ email: string | null; role: AdminRole }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email ?? null;
  if (!data.user) return { email, role: "sub" };
  const { data: row, error } = await supabase
    .from("admins")
    .select("role")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (error || !row) return { email, role: "owner" };
  return { email, role: row.role === "sub" ? "sub" : "owner" };
}
