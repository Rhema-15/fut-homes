import "server-only";
import { sendItListedEmail, sendItPaidEmail, sendItReceivedEmail } from "@/lib/email";
import type { ItApplication } from "@/lib/it-rooms";
import { secretClient } from "@/lib/supabase/admin";

// One-time owner emails for IT rooms. Flags on the application
// (migration 019) stop duplicates; before 019 is run the flag update
// simply fails quietly and the email still goes out once per trigger.

type Stage = "received" | "listed" | "paid";
const FLAG: Record<Stage, string> = {
  received: "emailed_received_at",
  listed: "emailed_listed_at",
  paid: "emailed_paid_at",
};

async function markEmailed(app: ItApplication, stage: Stage) {
  try {
    const { error } = await secretClient()
      .from("it_applications")
      .update({ [FLAG[stage]]: new Date().toISOString() })
      .eq("id", app.id)
      .is(FLAG[stage], null);
    if (error) console.warn(`IT ${stage} flag not saved (run SQL 019?):`, error.message);
  } catch (e) {
    console.warn(`IT ${stage} flag not saved:`, e);
  }
}

export async function notifyItOwner(app: ItApplication, stage: Stage): Promise<boolean> {
  const already =
    stage === "received" ? app.emailed_received_at : stage === "listed" ? app.emailed_listed_at : app.emailed_paid_at;
  if (already || !app.email) return false;
  const sent =
    stage === "received"
      ? await sendItReceivedEmail(app)
      : stage === "listed"
        ? await sendItListedEmail(app)
        : await sendItPaidEmail(app);
  if (sent) await markEmailed(app, stage);
  return sent;
}

// The IT application behind a listing, if any. Never throws: payments
// and publishing must not break if the table/columns are missing.
export async function itApplicationForListing(listingId: string | null | undefined): Promise<ItApplication | null> {
  if (!listingId) return null;
  try {
    const { data, error } = await secretClient()
      .from("it_applications")
      .select("*")
      .eq("listing_id", listingId)
      .limit(1)
      .maybeSingle();
    if (error) {
      console.warn("IT application lookup failed:", error.message);
      return null;
    }
    return (data as ItApplication | null) ?? null;
  } catch (e) {
    console.warn("IT application lookup failed:", e);
    return null;
  }
}

// Called when a listing becomes published: if it came from an IT
// application, email the owner their room link (once).
export async function notifyItListed(listingId: string): Promise<void> {
  const app = await itApplicationForListing(listingId);
  if (app) await notifyItOwner(app, "listed");
}
