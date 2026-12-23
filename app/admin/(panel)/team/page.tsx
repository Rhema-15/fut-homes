import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin-role";
import { revokeSub } from "./actions";
import InviteForm from "./invite-form";

export const instant = false;
export const metadata: Metadata = { title: "Team & access · FUT Homes admin", robots: { index: false } };

type Row = { user_id: string; email: string | null; role: string | null; label: string | null };

export default async function TeamPage() {
  await connection();
  if ((await currentAdmin()).role !== "owner") redirect("/admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("admins").select("user_id, email, role, label");
  const rows = (data ?? []) as Row[];

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Team &amp; access</h1>
      <p className="mt-1 text-sm text-neutral-500">
        You are the owner: everything, including payments. Sub-admins can manage listings, agents and photos —
        they never see payments or money. Revoke anyone here and their access ends immediately.
      </p>

      {error ? (
        <p className="mt-5 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          Run <code>017_admin_roles.sql</code> in Supabase first, then this page will list everyone.
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
          {rows.map((r) => (
            <li key={r.user_id} className="flex items-center gap-3 p-3 text-sm">
              <div className="flex-1">
                <p className="font-medium">{r.label || r.email || "Admin"}</p>
                <p className="text-neutral-500">
                  {r.email ?? "—"} · {r.role === "sub" ? "Sub-admin" : "Owner"}
                </p>
              </div>
              {r.role === "sub" && (
                <form action={revokeSub.bind(null, r.user_id)}>
                  <button type="submit" className="rounded-md border border-red-300 px-3 py-1.5 font-medium text-red-700">
                    Revoke
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-lg font-semibold">Add a sub-admin</h2>
      <div className="mt-3">
        <InviteForm />
      </div>
    </div>
  );
}
