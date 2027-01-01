"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { type PayState, startPayment } from "./actions";
import type { PaymentKind } from "@/lib/payments";
import { FUT_HOMES_WHATSAPP, whatsappLink } from "@/lib/contact";

const input =
  "min-h-12 w-full rounded-[12px] border-2 border-ink bg-white px-3 text-[16px] font-semibold text-ink placeholder:font-medium placeholder:text-muted";

type AvailabilityChoice = "confirmed_by_fut_homes" | "not_confirmed";

export default function PayForm({
  listingId,
  kind,
  totalText,
  listingCode,
  roomLabel,
}: {
  listingId: string;
  kind: PaymentKind;
  totalText: string;
  listingCode: string;
  roomLabel: string;
}) {
  const [state, action, pending] = useActionState<PayState, FormData>(startPayment.bind(null, listingId, kind), { error: null });
  const [showAvailabilityPopup, setShowAvailabilityPopup] = useState(false);
  const [availabilityChoice, setAvailabilityChoice] = useState<AvailabilityChoice | "">("");
  const formRef = useRef<HTMLFormElement>(null);
  const continueButtonRef = useRef<HTMLButtonElement>(null);
  const acceptedChoiceRef = useRef<AvailabilityChoice | "">("");

  useEffect(() => {
    if (!showAvailabilityPopup) return;
    continueButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowAvailabilityPopup(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showAvailabilityPopup]);

  const whatsappHref = whatsappLink(
    FUT_HOMES_WHATSAPP,
    `Hi FUT Homes, please confirm if this room is still available before I pay: ${roomLabel}, Listing #${listingCode}.`,
  );

  function continueWithChoice(choice: AvailabilityChoice) {
    acceptedChoiceRef.current = choice;
    setAvailabilityChoice(choice);
    setShowAvailabilityPopup(false);
    // Let React write the hidden choice into the form before submitting it.
    window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  }

  return (
    <>
      <form
        ref={formRef}
        action={action}
        className="flex flex-col gap-3.5"
        onSubmit={(event) => {
          if (kind === "move_in" && !acceptedChoiceRef.current) {
            event.preventDefault();
            setShowAvailabilityPopup(true);
          }
        }}
      >
        <input type="hidden" name="availability_confirmation" value={availabilityChoice} />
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

      {showAvailabilityPopup && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 p-3 min-[640px]:items-center min-[640px]:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowAvailabilityPopup(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="availability-popup-title"
            aria-describedby="availability-popup-body"
            className="sticker max-h-[calc(100dvh-24px)] w-full max-w-[520px] overflow-y-auto rounded-[18px] bg-white p-5 text-ink min-[640px]:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <p className="rounded-full border-2 border-ink bg-sticker-yellow px-3 py-1 text-[11px] font-extrabold tracking-[0.08em] uppercase">
                Before you pay
              </p>
              <button
                type="button"
                aria-label="Close availability popup"
                onClick={() => setShowAvailabilityPopup(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-lg leading-none font-extrabold"
              >
                ×
              </button>
            </div>

            <h2 id="availability-popup-title" className="mt-4 text-[26px] leading-[31px] font-extrabold tracking-[-0.02em]">
              Have you confirmed this room is still available?
            </h2>

            <div id="availability-popup-body" className="mt-3 flex flex-col gap-3 text-[15px] leading-6 font-medium text-slate">
              <p>
                Our website can receive payment at any time, but a room can be taken before we update the listing. Please message FUT Homes on
                WhatsApp and wait for us to confirm this exact room before paying.
              </p>
              <p className="rounded-[12px] border-2 border-ink bg-brand-50 px-3.5 py-3 font-semibold text-ink">
                If you pay without our confirmation and the room is no longer available, your refund will be the amount paid minus a ₦3,000
                processing and administration fee.
              </p>
              <p>
                If we confirmed the room for you and it later becomes unavailable, you will receive a full refund under our refund policy.
              </p>
            </div>

            <div className="mt-5 flex flex-col gap-3">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="sticker flex min-h-[52px] items-center justify-center rounded-md bg-[#1f8a4c] px-4 text-center text-[15px] font-extrabold text-white"
              >
                Confirm on WhatsApp first
              </a>
              <button
                ref={continueButtonRef}
                type="button"
                onClick={() => continueWithChoice("confirmed_by_fut_homes")}
                className="sticker flex min-h-[52px] items-center justify-center rounded-md bg-brand-700 px-4 text-center text-[15px] font-extrabold text-white"
              >
                Yes, FUT Homes confirmed it — continue to pay
              </button>
              <button
                type="button"
                onClick={() => continueWithChoice("not_confirmed")}
                className="px-3 py-1 text-center text-[13px] leading-5 font-bold text-muted underline underline-offset-4"
              >
                Pay without confirming — I accept the ₦3,000 deduction if it is unavailable
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
