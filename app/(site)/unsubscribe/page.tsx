import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { verifyUnsubscribeToken } from "@/lib/contacts";
import { secretClient } from "@/lib/supabase/admin";

export const instant = false;

export const metadata: Metadata = {
  title: "Unsubscribe · FUT Homes",
  robots: { index: false },
};

// Promo-email unsubscribe. The link is HMAC-signed (see lib/contacts),
// so only the person who received the email can use it.
export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  await connection();
  const params = await searchParams;
  const email = (typeof params.e === "string" ? params.e : "").trim().toLowerCase();
  const token = typeof params.t === "string" ? params.t : "";

  let done = false;
  if (email && token && verifyUnsubscribeToken(email, token)) {
    try {
      const { error } = await secretClient()
        .from("contacts")
        .update({ unsubscribed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("email", email)
        .is("unsubscribed_at", null);
      done = !error;
      if (error) console.error("unsubscribe failed:", error.code ?? error.message);
    } catch (e) {
      console.error("unsubscribe failed:", e instanceof Error ? e.message : e);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-10">
      <h1 className="text-3xl font-extrabold">{done ? "You're unsubscribed." : "That link didn't work."}</h1>
      <p className="text-neutral-700">
        {done
          ? `We won't send promotional emails to ${email} again. Receipts and messages about your own room or payment will still reach you.`
          : "The unsubscribe link looks incomplete or expired. Open the link from the email exactly as it was sent, or message us on WhatsApp and we will remove you."}
      </p>
      <Link href="/" className="font-semibold text-violet-700 underline">
        Back to FUT Homes
      </Link>
    </main>
  );
}
