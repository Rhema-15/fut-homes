import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { CONTACT_STATUSES, type Contact, type ContactStatus } from "@/lib/contacts";
import { formatWhatsapp } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import {
  addContact,
  backfillContacts,
  setContactStatus,
  setContactUnsubscribed,
  updateContact,
} from "./actions";

export const instant = false;

export const metadata: Metadata = {
  title: "Contact Book · FUT Homes admin",
  robots: { index: false },
};

const TAG_LABEL: Record<string, string> = {
  payer: "Paid us",
  it_owner: "IT room owner",
  room_seeker: "Room seeker",
  whatsapp: "WhatsApp",
};

const STATUS_STYLE: Record<ContactStatus, string> = {
  unreplied: "bg-amber-100 text-amber-900",
  follow_up: "bg-emerald-100 text-emerald-900",
  looking: "bg-pink-100 text-pink-900",
  done: "bg-neutral-200 text-neutral-700",
};

const statusOf = (c: Contact): ContactStatus => c.status ?? "looking";
const inputCls =
  "min-h-11 w-full min-w-0 rounded-md border border-neutral-300 bg-white px-3 text-sm";

function lagosToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}

function ContactFields({ c }: { c?: Contact }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-neutral-600">
        Name
        <input name="name" required defaultValue={c?.name ?? ""} placeholder="Student name" className={inputCls} />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-neutral-600">
        WhatsApp number
        <input
          name="whatsapp"
          required
          inputMode="tel"
          defaultValue={c?.whatsapp ? formatWhatsapp(c.whatsapp) : ""}
          placeholder="0803 000 0000"
          className={inputCls}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-neutral-600">
        Status
        <select name="status" defaultValue={c ? statusOf(c) : "unreplied"} className={inputCls}>
          {CONTACT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-neutral-600">
        Follow-up date
        <input name="follow_up_on" type="date" defaultValue={c?.follow_up_on ?? ""} className={inputCls} />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-neutral-600 sm:col-span-2">
        Looking for
        <input
          name="looking_for"
          defaultValue={c?.looking_for ?? ""}
          placeholder="e.g. GK self-contain, ₦300k, move in February"
          className={inputCls}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-neutral-600 sm:col-span-2">
        Email (optional)
        <input name="email" type="email" defaultValue={c?.email ?? ""} placeholder="Only if they gave it" className={inputCls} />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-neutral-600 sm:col-span-2">
        Notes
        <textarea
          name="notes"
          rows={2}
          defaultValue={c?.notes ?? ""}
          placeholder="What they said, what we promised, next step"
          className="w-full min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
        />
      </label>
    </div>
  );
}

export default async function ContactsPage({ searchParams }: PageProps<"/admin/contacts">) {
  await connection();
  const params = await searchParams;
  const tag = (typeof params.tag === "string" ? params.tag : "").trim();
  const statusParam = (typeof params.status === "string" ? params.status : "").trim();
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
        <h1 className="text-2xl font-semibold">Contact Book</h1>
        <p className="rounded-md bg-amber-50 p-3 text-sm">
          Contacts aren&apos;t set up in the database yet. Run{" "}
          <strong>supabase/migrations/020_contacts.sql</strong> and{" "}
          <strong>029_contact_book.sql</strong> in Supabase (SQL Editor → New query → paste →
          Run), then reload.
        </p>
      </div>
    );
  }

  const all = (data ?? []) as Contact[];
  const bookReady = all.length === 0 || "status" in (all[0] as object);
  const today = lagosToday();
  const counts = new Map<string, number>();
  for (const c of all) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  const subscribed = all.filter((c) => !c.unsubscribed_at).length;

  // Daily queue: unreplied first, then follow-ups due today or overdue.
  const due = all.filter(
    (c) => statusOf(c) !== "done" && c.follow_up_on && c.follow_up_on <= today,
  );
  const queue = [
    ...all.filter((c) => statusOf(c) === "unreplied"),
    ...due.filter((c) => statusOf(c) !== "unreplied"),
  ].sort((a, b) => (a.follow_up_on ?? "9999").localeCompare(b.follow_up_on ?? "9999"));

  let rows = tag ? all.filter((c) => c.tags.includes(tag)) : all;
  if (statusParam) rows = rows.filter((c) => statusOf(c) === statusParam);
  if (q) {
    rows = rows.filter((c) =>
      [c.name ?? "", c.email ?? "", c.whatsapp ?? "", c.looking_for ?? "", c.notes ?? ""].some(
        (v) => v.toLowerCase().includes(q),
      ),
    );
  }
  const exportQs = new URLSearchParams({
    ...(tag ? { tag } : {}),
    ...(q ? { q } : {}),
  }).toString();

  const chip = (active: boolean) =>
    `flex min-h-11 items-center rounded-full px-3 text-sm ${active ? "bg-neutral-900 font-semibold text-white" : "bg-neutral-100 text-neutral-700"}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Contact Book</h1>
        <div className="flex flex-wrap gap-2">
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
        {all.length} contacts · {subscribed} subscribed. Every person who messages FUT Homes goes
        in this book — name and number. Customer Support works the daily queue below, then updates
        each person&apos;s status, follow-up date and notes.
      </p>
      {!bookReady ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm">
          One setup step left: run <strong>supabase/migrations/029_contact_book.sql</strong> in
          Supabase, then reload. Adding contacts starts working after that.
        </p>
      ) : null}

      <section className="rounded-xl bg-[#5B2BE0] p-4 text-white">
        <h2 className="text-lg font-semibold">Today&apos;s queue</h2>
        <p className="mt-1 text-sm text-white/85">
          {all.filter((c) => statusOf(c) === "unreplied").length} unreplied · {due.length}{" "}
          follow-ups due · {all.filter((c) => statusOf(c) === "looking").length} looking for a
          room
        </p>
        {queue.length === 0 ? (
          <p className="mt-2 text-sm text-white/85">Queue clear. Nobody is waiting on us.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {queue.slice(0, 10).map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/10 px-3 py-2"
              >
                <span className="min-w-0 text-sm">
                  <strong>{c.name ?? "—"}</strong>
                  {c.looking_for ? ` · ${c.looking_for}` : ""}
                  {c.follow_up_on && c.follow_up_on < today
                    ? ` · overdue since ${c.follow_up_on}`
                    : c.follow_up_on === today
                      ? " · follow up today"
                      : ""}
                </span>
                {c.whatsapp ? (
                  <a
                    href={`https://wa.me/${c.whatsapp}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-11 items-center rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white"
                  >
                    WhatsApp
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="rounded-xl border border-neutral-200 bg-white p-4" open={all.length === 0}>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
          Add a contact
        </summary>
        <form action={addContact} className="mt-3 flex flex-col gap-3">
          <ContactFields />
          <button className="min-h-11 self-start rounded-full bg-[#5B2BE0] px-5 text-sm font-semibold text-white">
            Add to book
          </button>
          <p className="text-xs text-neutral-500">
            Same number already in the book? We update that person instead of adding them twice.
          </p>
        </form>
      </details>

      <div className="flex flex-wrap gap-2">
        <Link href="/admin/contacts" className={chip(!tag && !statusParam)}>
          All ({all.length})
        </Link>
        {CONTACT_STATUSES.map((s) => (
          <Link
            key={s.value}
            href={`/admin/contacts?status=${s.value}`}
            className={chip(statusParam === s.value)}
          >
            {s.label} ({all.filter((c) => statusOf(c) === s.value).length})
          </Link>
        ))}
        {[...counts.entries()].map(([t, n]) => (
          <Link key={t} href={`/admin/contacts?tag=${encodeURIComponent(t)}`} className={chip(tag === t)}>
            {TAG_LABEL[t] ?? t} ({n})
          </Link>
        ))}
      </div>

      <form className="flex gap-2" action="/admin/contacts">
        {tag ? <input type="hidden" name="tag" value={tag} /> : null}
        {statusParam ? <input type="hidden" name="status" value={statusParam} /> : null}
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, number, looking for, notes"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-neutral-300 px-3 text-sm"
        />
        <button className="min-h-11 rounded-full bg-neutral-100 px-4 text-sm font-semibold">Search</button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-md bg-neutral-50 p-4 text-sm text-neutral-600">
          Nobody here yet. Add the next person who messages FUT Homes above.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((c) => {
            const st = statusOf(c);
            return (
              <li key={c.id} className="rounded-lg border border-neutral-200 bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {c.name ?? "—"}{" "}
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[st]}`}>
                        {CONTACT_STATUSES.find((s) => s.value === st)?.label}
                      </span>{" "}
                      {c.unsubscribed_at ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                          Unsubscribed
                        </span>
                      ) : null}
                    </p>
                    <p className="break-all text-sm text-neutral-600">
                      {c.whatsapp ? formatWhatsapp(c.whatsapp) : "No number"}
                      {c.email ? ` · ${c.email}` : ""}
                    </p>
                    {c.looking_for ? (
                      <p className="text-sm">
                        <strong>Looking for:</strong> {c.looking_for}
                      </p>
                    ) : null}
                    {c.follow_up_on ? (
                      <p className={`text-sm ${c.follow_up_on <= today && st !== "done" ? "font-semibold text-red-700" : "text-neutral-600"}`}>
                        Follow up: {c.follow_up_on}
                        {c.follow_up_on < today && st !== "done" ? " (overdue)" : ""}
                      </p>
                    ) : null}
                    {c.notes ? <p className="whitespace-pre-wrap text-sm text-neutral-600">{c.notes}</p> : null}
                    <p className="text-xs text-neutral-500">
                      {c.tags.map((t) => TAG_LABEL[t] ?? t).join(" · ")}
                      {c.source ? ` · via ${c.source}` : ""} ·{" "}
                      {new Date(c.created_at).toLocaleDateString("en-NG")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {c.whatsapp ? (
                      <a
                        href={`https://wa.me/${c.whatsapp}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex min-h-11 items-center rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white"
                      >
                        WhatsApp
                      </a>
                    ) : null}
                    {st !== "done" ? (
                      <form action={setContactStatus.bind(null, c.id, "done")}>
                        <button className="min-h-11 rounded-full bg-neutral-100 px-3 text-sm">Mark done</button>
                      </form>
                    ) : null}
                    <form action={setContactUnsubscribed.bind(null, c.id, !c.unsubscribed_at)}>
                      <button className="min-h-11 rounded-full bg-neutral-100 px-3 text-sm">
                        {c.unsubscribed_at ? "Reactivate" : "Mark unsubscribed"}
                      </button>
                    </form>
                  </div>
                </div>
                <details className="mt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#5B2BE0]">
                    Edit status, looking for, follow-up, notes
                  </summary>
                  <form action={updateContact.bind(null, c.id)} className="mt-2 flex flex-col gap-3">
                    <ContactFields c={c} />
                    <button className="min-h-11 self-start rounded-full bg-neutral-900 px-5 text-sm font-semibold text-white">
                      Save
                    </button>
                  </form>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
