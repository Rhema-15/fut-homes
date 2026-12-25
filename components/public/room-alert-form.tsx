"use client";

import { useActionState, useState } from "react";
import { submitRoomAlert, type AlertFormState } from "@/app/(site)/rooms/alert-actions";
import { LOCATIONS } from "@/lib/locations";
import { BUDGETS, ROOM_TYPES, formatNaira } from "@/lib/options";
import PushAlertButton from "@/components/public/push-alert-button";
import Link from "next/link";

const initial: AlertFormState = { error: null };

const input =
  "h-12 w-full rounded-md border border-control-border bg-white px-3 text-base font-normal text-ink";

// "Not seeing your room? Tell us what you want." Prefilled from the
// student's current search when there is one. No account needed.
export default function RoomAlertForm({
  defaultLocation,
  defaultType,
  defaultMax,
  startOpen = false,
}: {
  defaultLocation?: string | null;
  defaultType?: string | null;
  defaultMax?: number | null;
  // The shareable /request page lands straight on the open form.
  startOpen?: boolean;
}) {
  const [state, formAction, pending] = useActionState(submitRoomAlert, initial);
  const [open, setOpen] = useState(startOpen);

  if (state.done) {
    return (
      <div className="sticker flex flex-col gap-1.5 rounded-[22px] bg-sticker-mint p-[18px]">
        <h2 className="text-[20px] leading-6 font-extrabold tracking-[-0.02em]">You&apos;re on the list. ✅</h2>
        <p className="text-sm leading-5 font-medium">
          When a room that matches what you want is listed, we&apos;ll email you the link.
          First to see it, first to inspect.
        </p>
        {state.matches && state.matches.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm leading-5 font-extrabold">
              Good news — {state.matches.length === 1 ? "a room like that is" : "rooms like that are"} already listed:
            </p>
            {state.matches.map((m) => (
              <Link
                key={m.id}
                href={`/rooms/${m.id}`}
                className="flex items-center justify-between gap-3 rounded-md border-2 border-ink bg-white px-3 py-2.5 text-sm font-bold"
              >
                <span className="min-w-0">
                  {m.title}
                  {m.area ? <span className="block text-xs font-semibold text-muted">{m.area}</span> : null}
                </span>
                <span className="shrink-0">{formatNaira(m.price)}</span>
              </Link>
            ))}
            <p className="text-xs leading-4 font-medium">
              Your alert stays on either way, so you still hear about new ones.
            </p>
          </div>
        )}
        {state.email && <PushAlertButton email={state.email} />}
      </div>
    );
  }

  // Compact by default (newsletter style): one small bar, tap to open
  // the form. The full form crowded the page (Rhema's test).
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="sticker flex w-full items-center justify-between gap-3 rounded-[18px] bg-sticker-yellow px-4 py-3 text-left"
      >
        <span className="text-[15px] leading-5 font-extrabold tracking-[-0.01em]">
          🔔 Not seeing your room? Get alerts
        </span>
        <span className="shrink-0 rounded-md border-2 border-ink bg-white px-3 py-1.5 text-sm font-extrabold">
          Tap here
        </span>
      </button>
    );
  }

  return (
    <div className="sticker flex flex-col gap-3 rounded-[22px] bg-sticker-yellow p-[18px]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[20px] leading-6 font-extrabold tracking-[-0.02em]">
            Not seeing your room? Tell us what you want.
          </h2>
          <p className="text-sm leading-5 font-medium">
            Area, room type and budget. When a matching room is listed, we email you at once.
            No account, 30 seconds.
          </p>
        </div>
        {!startOpen && (
          <button
            type="button"
            aria-label="Close room alerts"
            onClick={() => setOpen(false)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-base font-extrabold"
          >
            ✕
          </button>
        )}
      </div>
      <form action={formAction} className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Your name
            <input name="name" required autoComplete="name" placeholder="e.g. Aisha Bello" className={input} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            WhatsApp number
            <input
              name="whatsapp"
              required
              inputMode="tel"
              autoComplete="tel"
              placeholder="0803 123 4567"
              className={input}
            />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Email (where the alert goes)
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            className={input}
          />
        </label>
        <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Area
            <select name="location" defaultValue={defaultLocation ?? "any"} className={input}>
              <option value="any">Anywhere near FUT</option>
              {Object.entries(LOCATIONS).map(([id, loc]) => (
                <option key={id} value={id}>
                  {loc.full}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Room type
            <select name="room_type" defaultValue={defaultType ?? "any"} className={input}>
              <option value="any">Any type</option>
              {Object.entries(ROOM_TYPES).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Highest budget / year
            <select name="max_budget" defaultValue={defaultMax ? String(defaultMax) : ""} className={input}>
              <option value="">Any budget</option>
              {BUDGETS.map((b) => (
                <option key={b} value={b}>
                  Up to {formatNaira(b)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {state.error && (
          <p role="alert" className="rounded-md border-2 border-ink bg-white px-3 py-2 text-sm font-semibold">
            {state.error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="flex h-12 items-center justify-center rounded-md border-2 border-ink bg-brand-700 font-extrabold text-white disabled:opacity-60"
        >
          {pending ? "Saving…" : "Alert me when one lists"}
        </button>
        <p className="text-xs leading-4 font-medium">
          Only room alerts to this email. Stop anytime from the link in every alert.
        </p>
      </form>
    </div>
  );
}
