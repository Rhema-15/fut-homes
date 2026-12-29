import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { normalizeWhatsapp } from "@/lib/options";
import { secretClient } from "@/lib/supabase/admin";

// Contacts list for promotions, quietly collected from real
// interactions (payments, IT applications). No student signups.
// Only email people who gave us their address for something real,
// and every promo email must carry the unsubscribe link below —
// otherwise Gmail marks us spam and even receipts stop landing.

export type ContactStatus = "unreplied" | "follow_up" | "looking" | "done";

export const CONTACT_STATUSES: { value: ContactStatus; label: string }[] = [
  { value: "unreplied", label: "Unreplied" },
  { value: "follow_up", label: "Follow-up" },
  { value: "looking", label: "Looking" },
  { value: "done", label: "Done" },
];

export type Contact = {
  id: string;
  name: string | null;
  email: string | null;
  whatsapp: string | null;
  tags: string[];
  source: string | null;
  unsubscribed_at: string | null;
  created_at: string;
  updated_at: string;
  // Contact Book fields (migration 029); optional so the page still
  // renders before that migration is run.
  status?: ContactStatus | null;
  looking_for?: string | null;
  follow_up_on?: string | null;
  notes?: string | null;
  last_contacted_at?: string | null;
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Adds or updates a contact, merging tags. Never throws and is a
// no-op before migration 020 is run, so callers can fire and forget.
export async function upsertContact(input: {
  name?: string | null;
  email?: string | null;
  whatsapp?: string | null;
  tag: string;
  source: string;
}): Promise<void> {
  try {
    const email = (input.email ?? "").trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 160) return;
    const db = secretClient();
    const { data: existing, error: readError } = await db
      .from("contacts")
      .select("id, name, whatsapp, tags")
      .eq("email", email)
      .maybeSingle();
    if (readError) {
      // Table missing (020 not run) or transient: stay quiet.
      console.warn("contacts read skipped:", readError.code ?? readError.message);
      return;
    }
    const row = existing as Pick<Contact, "id" | "name" | "whatsapp" | "tags"> | null;
    const tags = Array.from(new Set([...(row?.tags ?? []), input.tag]));
    const whatsapp = input.whatsapp ? normalizeWhatsapp(input.whatsapp) : null;
    const name = input.name?.trim().slice(0, 120) || null;
    const { error } = await db.from("contacts").upsert(
      {
        email,
        name: name ?? row?.name ?? null,
        whatsapp: whatsapp ?? row?.whatsapp ?? null,
        tags,
        source: input.source.slice(0, 80),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "email" },
    );
    if (error) console.warn("contacts upsert skipped:", error.code ?? error.message);
  } catch (e) {
    console.warn("contacts upsert skipped:", e instanceof Error ? e.message : e);
  }
}

// --- Unsubscribe links -------------------------------------------------
// Signed with the Supabase secret key (or CONTACTS_SECRET if set), so
// nobody can unsubscribe someone else by guessing their email.

function unsubscribeSecret(): string | null {
  return process.env.CONTACTS_SECRET || process.env.SUPABASE_SECRET_KEY || null;
}

export function unsubscribeToken(email: string): string | null {
  const secret = unsubscribeSecret();
  if (!secret) return null;
  return createHmac("sha256", secret)
    .update(`unsubscribe:${email.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  const expected = unsubscribeToken(email);
  if (!expected || token.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

// For future promo emails: put this link in the footer.
export function unsubscribeUrl(email: string): string | null {
  const token = unsubscribeToken(email);
  if (!token) return null;
  return `https://fut-homes.name.ng/unsubscribe?e=${encodeURIComponent(email.trim().toLowerCase())}&t=${token}`;
}
