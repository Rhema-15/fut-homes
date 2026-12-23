"use client";

import { useActionState } from "react";
import { type PayState, startPayment } from "./actions";
import type { PaymentKind } from "@/lib/payments";

const input =
  "min-h-12 w-full rounded-[12px] border-2 border-ink bg-white px-3 text-[16px] font-semibold text-ink placeholder:font-medium placeholder:text-muted";

export default function PayForm({ listingId, kind, totalText }: { listingId: string; kind: PaymentKind; totalText: string }) {
  const [state, action, pending] = useActionState<PayState, FormData>(startPayment.bind(null, listingId, kind), { error: null });

  return (
    <form action={action} className="flex flex-col gap-3.5">
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        Full name
        <input name="name" required autoComplete="name" placeholder="Amina Bello" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        Email (your receipt goes here)
        <input name="email" type="email" required autoComplete="email" inputMode="email" placeholder="you@gmail.com" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-bold">
        WhatsApp number
        <input name="phone" type="tel" required autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" className={input} />
      </label>

      {state.error && (
        <p role="alert" className="rounded-md border-2 border-error bg-white px-3 py-2 text-sm font-bold text-error">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="sticker flex h-[52px] items-center justify-center rounded-md bg-brand-700 px-4 text-[16px] font-extrabold text-white disabled:opacity-70"
      >
        {pending ? "Getting your transfer account…" : `Pay ${totalText} by transfer`}
      </button>
      <p className="text-center text-xs font-medium text-muted">
        Next, we&apos;ll give you an account number to transfer to from your bank app. Your receipt comes straight after the money lands.
      </p>
      <p className="text-center text-xs font-medium text-muted">
        By paying, you agree to our{" "}
        <a href="/refunds" className="font-bold text-brand-700 underline underline-offset-2">
          refund policy
        </a>
        .
      </p>
    </form>
  );
}
