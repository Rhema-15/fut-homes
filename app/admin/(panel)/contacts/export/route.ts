import { createClient } from "@/lib/supabase/server";
import type { Contact } from "@/lib/contacts";

// CSV of contacts (respecting ?tag= and ?q= like the list page).
// Admin session required — RLS blocks everyone else, and we check
// the login here too so the download never leaks.
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Not signed in.", { status: 401 });

  const params = new URL(request.url).searchParams;
  const tag = (params.get("tag") ?? "").trim();
  const q = (params.get("q") ?? "").trim().toLowerCase();
  let query = supabase
    .from("contacts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (tag) query = query.contains("tags", [tag]);
  const { data, error } = await query;
  if (error) return new Response("Contacts are not set up yet (run SQL 020).", { status: 503 });

  let rows = (data ?? []) as Contact[];
  if (q) {
    rows = rows.filter((c) =>
      [c.name ?? "", c.email ?? "", c.whatsapp ?? "", c.looking_for ?? "", c.notes ?? ""].some((v) => v.toLowerCase().includes(q)),
    );
  }
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = [
    "name,email,whatsapp,status,looking_for,follow_up_on,notes,tags,source,unsubscribed,created_at",
    ...rows.map((c) =>
      [
        cell(c.name ?? ""),
        cell(c.email ?? ""),
        cell(c.whatsapp ?? ""),
        cell(c.status ?? ""),
        cell(c.looking_for ?? ""),
        cell(c.follow_up_on ?? ""),
        cell(c.notes ?? ""),
        cell(c.tags.join(";")),
        cell(c.source ?? ""),
        c.unsubscribed_at ? "yes" : "no",
        c.created_at,
      ].join(","),
    ),
  ].join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fut-homes-contacts${tag ? `-${tag}` : ""}.csv"`,
    },
  });
}
