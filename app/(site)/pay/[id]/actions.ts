"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { secretClient } from "@/lib/supabase/admin";
import { type PaymentKind, initializePaystack, newReference, payableRoom, paymentsEnabled } from "@/lib/payments";

export type PayState = { error: string | null };

export async function startPayment(listingId: string, kind: PaymentKind, _prev: PayState, formData: FormData): Promise<PayState> {
  if (!paymentsEnabled()) return { error: "Payments aren't switched on yet. Message FUT Homes on WhatsApp to pay." };

  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 120);
  const phoneDigits = String(formData.get("phone") ?? "").replace(/\D/g, "");
  if (name.length < 2) return { error: "Enter your full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a working email. Your receipt goes there." };
  if (phoneDigits.length < 10 || phoneDigits.length > 13) return { error: "Enter your WhatsApp number, like 0803 123 4567." };

  // Price comes from the database, never from the form.
  const payable = await payableRoom(listingId, kind);
  if ("error" in payable) return payable;

  const reference = newReference();
  const db = secretClient();
  const { data: payment, error } = await db
    .from("payments")
    .insert({
      reference,
      listing_id: payable.room.id,
      agent_id: payable.room.agent_id,
      kind,
      amount: payable.total,
      items: payable.items,
      room_snapshot: payable.snapshot,
      student_name: name,
      student_email: email,
      student_phone: phoneDigits,
    })
    .select("id")
    .single();
  if (error || !payment) {
    console.error("startPayment insert", error);
    return { error: "Couldn't start the payment. Try again, or message FUT Homes on WhatsApp." };
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "fut-homes.name.ng";
  const proto = host.startsWith("localhost") ? "http" : "https";

  const url = await initializePaystack({
    email,
    amount: payable.total,
    reference,
    callbackUrl: `${proto}://${host}/pay/done`,
    metadata: {
      payment_id: payment.id,
      listing: payable.snapshot.code,
      kind,
      custom_fields: [
        { display_name: "Student", variable_name: "student", value: name },
        { display_name: "WhatsApp", variable_name: "whatsapp", value: phoneDigits },
        { display_name: "Listing", variable_name: "listing", value: `#${payable.snapshot.code}` },
      ],
    },
  });
  if (!url) return { error: "Paystack didn't respond. Try again in a minute." };
  redirect(url);
}
