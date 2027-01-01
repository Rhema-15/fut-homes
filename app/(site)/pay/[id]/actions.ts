"use server";

import { redirect } from "next/navigation";
import { secretClient } from "@/lib/supabase/admin";
import {
  type Payment,
  type PaymentKind,
  heldBySomeoneElse,
  initializeBrytPayment,
  markPaymentFailed,
  newReference,
  payableRoom,
  paymentsEnabled,
  storeTransfer,
} from "@/lib/payments";

export type PayState = { error: string | null };

export async function startPayment(listingId: string, kind: PaymentKind, _prev: PayState, formData: FormData): Promise<PayState> {
  if (!paymentsEnabled()) return { error: "Payments aren't switched on yet. Message FUT Homes on WhatsApp to pay." };

  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 120);
  const phoneDigits = String(formData.get("phone") ?? "").replace(/\D/g, "");
  const availabilityConfirmation = String(formData.get("availability_confirmation") ?? "");
  if (name.length < 2) return { error: "Enter your full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a working email. Your receipt goes there." };
  if (phoneDigits.length < 10 || phoneDigits.length > 13) return { error: "Enter your WhatsApp number, like 0803 123 4567." };
  if (
    kind === "move_in" &&
    availabilityConfirmation !== "confirmed_by_fut_homes" &&
    availabilityConfirmation !== "not_confirmed"
  ) {
    return { error: "Please confirm whether FUT Homes has confirmed this room is still available before paying." };
  }

  // Price comes from the database, never from the form. payableRoom also
  // refuses if someone else's pending payment is holding the room.
  const payable = await payableRoom(listingId, kind);
  if ("error" in payable) return payable;

  const reference = newReference();
  const db = secretClient();
  const { data: inserted, error } = await db
    .from("payments")
    .insert({
      reference,
      listing_id: payable.room.id,
      agent_id: payable.room.agent_id,
      kind,
      amount: payable.total,
      items: payable.items,
      room_snapshot:
        kind === "move_in"
          ? {
              ...payable.snapshot,
              availability_confirmation: availabilityConfirmation as "confirmed_by_fut_homes" | "not_confirmed",
            }
          : payable.snapshot,
      student_name: name,
      student_email: email,
      student_phone: phoneDigits,
    })
    .select("*")
    .single();
  if (error || !inserted) {
    console.error("startPayment insert", error);
    return { error: "Couldn't start the payment. Try again, or message FUT Homes on WhatsApp." };
  }
  const payment = inserted as Payment;

  // Two students submitting at once: the earliest pending payment holds
  // the room, later ones stop here before any account is created.
  if (await heldBySomeoneElse(payment)) {
    await markPaymentFailed(payment, "Another student was already securing this room");
    return { error: "Someone is securing this room right now. Check back in about 30 minutes — if they don't pay, it opens up again." };
  }

  const transfer = await initializeBrytPayment({
    reference,
    amount: payable.total,
    email,
    name,
    phone: phoneDigits,
    metadata: {
      payment_id: payment.id,
      listing: payable.snapshot.code,
      kind,
    },
  });
  if (!transfer) {
    await markPaymentFailed(payment, "BRYT Pay initialize failed");
    return { error: "Couldn't start the bank transfer. Try again in a minute, or message FUT Homes on WhatsApp." };
  }
  if (!(await storeTransfer(payment, transfer))) {
    // The student never saw the account number, so failing the payment
    // is safe — nothing payable is left behind.
    await markPaymentFailed(payment, "Couldn't save transfer instructions");
    return { error: "Couldn't start the bank transfer. Try again in a minute, or message FUT Homes on WhatsApp." };
  }
  redirect(`/pay/transfer/${reference}`);
}
