import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import type { Contact } from "@/lib/contacts";
import { formatWhatsapp } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { backfillContacts, setContactUnsubscribed } from "./actions";

export const instant = false;

export const metadata: Metadata = {
  title: "Contacts · FUT Homes admin",
  robots: { index: false },
};

const TAG_LABEL: Record<string, string> = {
  payer: "Paid us",
  it_owner: "IT room owner",
  room_seeker: "Room seeker",
};

export default async function ContactsPage({ searchParams }: PageProps<"/admin/contacts">) {
  await connection();
  const params = await searchParams;
  const tag = (typeof params.tag === "string" ? params.tag : "").trim();
  const q = (typeof params.q === "string" ? params.q : "").trim().toLowerCase().slice(0, 80);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Contacts</h1>
        <p className="rounded-md bg-amber-50 p-3 text-sm">
          Contacts aren&apos;t set up in the database yet. Run{" "}
          <strong>supabase/migrations/020_contacts.sql</strong> in Supabase (SQL Editor → New query →
          paste → Run), then reload. Collection from payments and IT applications starts automatically.
        </p>
      </div>
    );
  }

  const all = (data ?? []) as Contact[];
  const counts = new Map<string, number>();
  for (const c of all) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  const subscribed = all.filter((c) => !c.unsubscribed_at).length;

  let rows = tag ? all.filter((c) => c.tags.includes(tag)) : all;
  if (q) {
    rows = rows.filter((c) =>
      [c.name ?? "", c.email, c.whatsapp ?? ""].some((v) => v.toLowerCase().includes(q)),
    );
  }
  const exportQs = new URLSearchParams({
    ...(tag ? { tag } : {}),
    ...(q ? { q } : {}),
  }).toString();

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm ${active ? "bg-neutral-900 font-semibold text-white" : "bg-neutral-100 text-neutral-700"}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Contacts</h1>
        <div className="flex gap-2">
          <form action={backfillContacts}>
            <button className="min-h-11 rounded-full bg-neutral-100 px-4 text-sm font-semibold">
              Import existing payers + IT owners
            </button>
          </form>
          <a
            href={`/admin/contacts/export${exportQs ? `?${exportQs}` : ""}`}
            className="flex min-h-11 items-center rounded-full bg-neutral-900 px-4 text-sm font-semibold text-white"
          >
            Export CSV
          </a>
        </div>
      </div>
      <p className="text-sm text-neutral-600">
        {all.length} contacts · {subscribed} subscribed. Collected automatically when someone pays or
        applies for IT rooms. Only email people who gave us their address, and always include the
        unsubscribe link.
      </p>

      <div className="flex flex-wrap gap-2">
        <Link href="/admin/contacts" className={chip(!tag)}>
          All ({all.length})
        </Link>
        {[...counts.entries()].map(([t, n]) => (
          <Link key={t} href={`/admin/contacts?tag=${encodeURIComponent(t)}`} className={chip(tag === t)}>
            {TAG_LABEL[t] ?? t} ({n})
          </Link>
        ))}
      </div>

      <form className="flex gap-2" action="/admin/contacts">
        {tag ? <input type="hidden" name="tag" value={tag} /> : null}
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, email or WhatsApp"
          className="min-h-11 flex-1 rounded-md border border-neutral-300 px-3 text-sm"
        />
        <button className="min-h-11 rounded-full bg-neutral-100 px-4 text-sm font-semibold">Search</button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-md bg-neutral-50 p-4 text-sm text-neutral-600">
          No contacts here yet. They appear automatically after payments and IT applications — or tap
          “Import existing” above.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white p-3"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {c.name ?? "—"}{" "}
                  {c.unsubscribed_at ? (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                      Unsubscribed
                    </span>
                  ) : null}
                </p>
                <p className="break-all text-sm text-neutral-600">
                  {c.email}
                  {c.whatsapp ? ` · ${formatWhatsapp(c.whatsapp)}` : ""}
                </p>
                <p className="text-xs text-neutral-500">
                  {c.tags.map((t) => TAG_LABEL[t] ?? t).join(" · ")}
                  {c.source ? ` · via ${c.source}` : ""} ·{" "}
                  {new Date(c.created_at).toLocaleDateString("en-NG")}
                </p>
              </div>
              <form action={setContactUnsubscribed.bind(null, c.id, !c.unsubscribed_at)}>
                <button className="min-h-11 rounded-full bg-neutral-100 px-3 text-sm">
                  {c.unsubscribed_at ? "Reactivate" : "Mark unsubscribed"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
