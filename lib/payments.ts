import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { secretClient } from "@/lib/supabase/admin";
import { ROOM_TYPES, listingCode, rentPeriodText, type RoomType } from "@/lib/options";
import { placeLabel } from "@/lib/locations";

// Students pay FUT Homes through Paystack. Flow:
// 1. /pay/<room>?for=move_in|inspection: student enters name, email, phone.
// 2. startPayment saves a "pending" payment and sends them to Paystack.
// 3. Paystack sends them back to /pay/done (and calls our webhook).
// 4. finalizePayment asks Paystack if the money really arrived, marks the
//    payment paid, gives it a receipt number, and marks the room taken.
// Amounts are always worked out here from the database, never from the form.

export type PaymentKind = "inspection" | "move_in";
export type Item = { label: string; amount: number };
export type RoomSnapshot = {
  code: string;
  title: string;
  room_type: RoomType;
  type_label: string;
  place: string | null;
  rent_period: string;
  agent_name: string | null;
};

export type Payment = {
  id: string;
  reference: string;
  listing_id: string | null;
  kind: PaymentKind;
  amount: number;
  items: Item[];
  room_snapshot: RoomSnapshot;
  student_name: string;
  student_email: string;
  student_phone: string;
  status: "pending" | "paid" | "failed";
  receipt_no: number | null;
  channel: string | null;
  paid_at: string | null;
  emailed_at: string | null;
  agent_paid_at: string | null;
  created_at: string;
};

export function paymentsEnabled(): boolean {
  return !!process.env.PAYSTACK_SECRET_KEY && !!process.env.SUPABASE_SECRET_KEY;
}

export function isTestMode(): boolean {
  return (process.env.PAYSTACK_SECRET_KEY ?? "").startsWith("sk_test_");
}

export function receiptNumber(n: number | null): string {
  return n === null ? "—" : `FH-${String(n).padStart(6, "0")}`;
}

export const KIND_LABEL: Record<PaymentKind, string> = {
  inspection: "Inspection fee",
  move_in: "Rent and move-in fees",
};

type RoomRow = {
  id: string;
  agent_id: string | null;
  title: string;
  room_type: RoomType | null;
  area: string | null;
  location: string | null;
  price: number | null;
  agent_fee: number | null;
  caution_fee: number | null;
  inspection_fee: number | null;
  rent_months: number | null;
  status: "available" | "taken";
  is_published: boolean;
  agents: { name: string; is_active: boolean } | null;
};

export type PayableRoom = { room: RoomRow; items: Item[]; total: number; snapshot: RoomSnapshot };

// What a student would pay for this room, or a reason they can't.
export async function payableRoom(listingId: string, kind: PaymentKind): Promise<PayableRoom | { error: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return { error: "This room wasn't found." };
  const { data, error } = await secretClient()
    .from("listings")
    .select(
      "id, agent_id, title, room_type, area, location, price, agent_fee, caution_fee, inspection_fee, rent_months, status, is_published, agents(name, is_active)",
    )
    .eq("id", listingId)
    .maybeSingle();
  if (error) {
    console.error("payableRoom", error);
    return { error: "Payments aren't set up yet. Message FUT Homes on WhatsApp to pay." };
  }
  const room = data as unknown as RoomRow | null;
  if (!room || !room.is_published || !room.agents?.is_active || !room.room_type) return { error: "This room isn't on FUT Homes any more." };
  if (room.status === "taken") return { error: "Sorry, this room has just been taken." };
  if (kind === "move_in" && room.room_type === "shared") {
    const { data: s } = await secretClient().from("listings").select("spaces_left").eq("id", room.id).maybeSingle();
    if ((s as { spaces_left: number | null } | null)?.spaces_left === 0) return { error: "Sorry, all the roommate spaces in this room are taken." };
  }

  const items: Item[] = [];
  if (kind === "inspection") {
    if (!room.inspection_fee) return { error: "This room has no inspection fee to pay." };
    items.push({ label: "Inspection fee", amount: room.inspection_fee });
  } else {
    if (!room.price) return { error: "This room has no price yet. Message FUT Homes on WhatsApp." };
    const rentLabel = room.room_type === "shared" ? "Your share of rent" : "Rent";
    items.push({ label: `${rentLabel} (${rentPeriodText(room.rent_months)})`, amount: room.price });
    if (room.agent_fee) items.push({ label: "Agent fee", amount: room.agent_fee });
    if (room.caution_fee) items.push({ label: "Caution fee", amount: room.caution_fee });
  }
  const total = items.reduce((s, i) => s + i.amount, 0);
  return {
    room,
    items,
    total,
    snapshot: {
      code: listingCode(room.id),
      title: room.title,
      room_type: room.room_type,
      type_label: ROOM_TYPES[room.room_type],
      place: placeLabel(room),
      rent_period: rentPeriodText(room.rent_months),
      agent_name: room.agents?.name ?? null,
    },
  };
}

export function newReference(): string {
  return `FH${Date.now().toString(36).toUpperCase()}${randomBytes(10).toString("hex").toUpperCase()}`;
}

async function paystack<T>(path: string, init?: RequestInit): Promise<{ status: boolean; message: string; data: T }> {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  return res.json();
}

export async function initializePaystack(p: {
  email: string;
  amount: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}): Promise<string | null> {
  try {
    const result = await paystack<{ authorization_url: string }>("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email: p.email,
        amount: String(p.amount * 100), // kobo
        currency: "NGN",
        reference: p.reference,
        callback_url: p.callbackUrl,
        metadata: p.metadata,
      }),
    });
    if (!result.status) console.error("Paystack initialize:", result.message);
    return result.status ? result.data.authorization_url : null;
  } catch (e) {
    console.error("Paystack initialize failed", e);
    return null;
  }
}

// Webhook calls are signed with our secret key (HMAC SHA512 of the body).
export function validPaystackSignature(body: string, signature: string | null): boolean {
  if (!signature || !process.env.PAYSTACK_SECRET_KEY) return false;
  const expected = createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(body).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function getPayment(reference: string): Promise<Payment | null> {
  if (!/^FH[A-Z0-9]{20,40}$/.test(reference)) return null;
  const { data } = await secretClient().from("payments").select("*").eq("reference", reference).maybeSingle();
  return (data as Payment | null) ?? null;
}

// Checks with Paystack and records the result. Safe to call many times
// (the redirect and the webhook both call it): only the first marks it paid.
export async function finalizePayment(reference: string): Promise<Payment | null> {
  const payment = await getPayment(reference);
  if (!payment || payment.status !== "pending") return payment;

  let verified: { status: string; amount: number; currency: string; channel: string; paid_at: string | null };
  try {
    const result = await paystack<typeof verified>(`/transaction/verify/${encodeURIComponent(reference)}`);
    if (!result.status) return payment;
    verified = result.data;
  } catch (e) {
    console.error("Paystack verify failed", e);
    return payment;
  }

  const db = secretClient();
  if (verified.status === "failed") {
    await db.from("payments").update({ status: "failed" }).eq("reference", reference).eq("status", "pending");
    return { ...payment, status: "failed" };
  }
  if (verified.status !== "success") return payment; // abandoned / still going
  if (verified.currency !== "NGN" || verified.amount !== payment.amount * 100) {
    console.error(`Payment ${reference}: Paystack amount ${verified.amount} ${verified.currency} doesn't match ${payment.amount * 100} NGN`);
    return payment;
  }

  const { data: no, error: noError } = await db.rpc("next_receipt_no");
  if (noError) console.error(`Payment ${reference}: receipt number`, noError);
  const { data: updated, error: updateError } = await db
    .from("payments")
    .update({
      status: "paid",
      receipt_no: no,
      channel: verified.channel,
      paid_at: verified.paid_at ?? new Date().toISOString(),
    })
    .eq("reference", reference)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (updateError) console.error(`Payment ${reference}: saving as paid failed`, updateError);
  if (!updated) return getPayment(reference); // someone else finished it first

  const paid = updated as Payment;
  // Email the receipt after the response, so the student isn't kept waiting.
  after(async () => {
    const { sendReceiptEmail, sendAdminPaymentAlert } = await import("@/lib/email");
    const [sent] = await Promise.all([sendReceiptEmail(paid), sendAdminPaymentAlert(paid)]);
    if (sent) {
      await secretClient().from("payments").update({ emailed_at: new Date().toISOString() }).eq("id", paid.id);
    }
  });
  // A paid move-in takes the room off the market, so nobody else pays for
  // it. Shared rooms count down "roommates needed" and come down at 0
  // (if Rhema didn't set a number, they stay up).
  if (paid.kind === "move_in" && paid.listing_id) {
    const now = new Date().toISOString();
    const takeDown = () =>
      db.from("listings").update({ status: "taken", taken_at: now }).eq("id", paid.listing_id!).eq("status", "available");
    if (paid.room_snapshot.room_type !== "shared") {
      await takeDown();
    } else {
      const { data: s } = await db.from("listings").select("spaces_left").eq("id", paid.listing_id).maybeSingle();
      const left = (s as { spaces_left: number | null } | null)?.spaces_left ?? null;
      if (left !== null) {
        const next = Math.max(0, left - 1);
        await db.from("listings").update({ spaces_left: next }).eq("id", paid.listing_id).eq("spaces_left", left);
        if (next === 0) await takeDown();
      }
    }
  }
  return paid;
}
