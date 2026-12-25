import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { verifyStopAlertsToken } from "@/lib/room-alerts";
import { secretClient } from "@/lib/supabase/admin";

export const instant = false;

export const metadata: Metadata = {
  title: "Stop room alerts · FUT Homes",
  robots: { index: false },
};

// Stop-alerts link from every room alert email. HMAC-signed (see
// lib/room-alerts), so only the person who got the email can use it.
export default async function StopAlertsPage({ searchParams }: PageProps<"/alerts/stop">) {
  await connection();
  const params = await searchParams;
  const email = (typeof params.e === "string" ? params.e : "").trim().toLowerCase();
  const token = typeof params.t === "string" ? params.t : "";

  let done = false;
  if (email && token && verifyStopAlertsToken(email, token)) {
    try {
      const { error } = await secretClient()
        .from("room_alerts")
        .update({ active: false, updated_at: new Date().toISOString() })
        .eq("email", email)
        .eq("active", true);
      done = !error;
      if (error) console.error("stop alerts failed:", error.code ?? error.message);
    } catch (e) {
      console.error("stop alerts failed:", e instanceof Error ? e.message : e);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-10">
      <h1 className="text-3xl font-extrabold">{done ? "Room alerts stopped." : "That link didn't work."}</h1>
      <p className="text-neutral-700">
        {done
          ? `We won't email ${email} about new rooms again. Still looking? Set a new alert on the rooms page anytime.`
          : "The link looks incomplete or expired. Open the link from the email exactly as it was sent, or message us on WhatsApp and we will stop them."}
      </p>
      <Link href="/rooms" className="font-semibold text-violet-700 underline">
        Browse rooms
      </Link>
    </main>
  );
}
