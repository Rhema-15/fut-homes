"use client";

import { useState } from "react";
import { LOCATIONS } from "@/lib/locations";
import {
  CLEANLINESS_OPTIONS,
  GENDERS,
  LEVELS,
  ROOM_TYPE_PREFS,
  SLEEP_OPTIONS,
  SOCIAL_OPTIONS,
  STUDY_OPTIONS,
} from "@/lib/roommates";

const input =
  "h-12 w-full rounded-md border border-control-border bg-white px-3 text-base font-normal text-ink";
const label = "flex flex-col gap-1.5 text-sm font-semibold";

function Options({ options }: { options: Record<string, string> }) {
  return (
    <>
      {Object.entries(options).map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </>
  );
}

// "Find me a roommate." No account; FUT Homes matches by hand and
// introduces matches on WhatsApp. Details are never public.
export default function RoommateForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/roommates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          whatsapp: fd.get("whatsapp"),
          email: fd.get("email"),
          gender: fd.get("gender"),
          level: fd.get("level"),
          budget: fd.get("budget"),
          location: fd.get("location"),
          room_type_pref: fd.get("room_type_pref"),
          sleep: fd.get("sleep"),
          study: fd.get("study"),
          cleanliness: fd.get("cleanliness"),
          social: fd.get("social"),
          notes: fd.get("notes"),
          consent: fd.get("consent") === "on",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Your application could not be sent. Check your connection and try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Your application could not be sent. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="sticker flex flex-col gap-1.5 rounded-[22px] bg-sticker-mint p-[18px]">
        <h2 className="text-[20px] leading-6 font-extrabold tracking-[-0.02em]">You&apos;re on the list. ✅</h2>
        <p className="text-sm leading-5 font-medium">
          We match students by hand, so give us a little time. When we find someone who fits your
          budget, area and lifestyle, we will introduce you both on WhatsApp. Your details stay
          private until you both agree.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
        <label className={label}>
          Your name
          <input name="name" required autoComplete="name" placeholder="e.g. Aisha Bello" className={input} />
        </label>
        <label className={label}>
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
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
        <label className={label}>
          Email (optional)
          <input
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className={input}
          />
        </label>
        <label className={label}>
          Your budget per year (your share)
          <input
            name="budget"
            required
            inputMode="numeric"
            placeholder="e.g. 150000"
            className={input}
          />
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-3">
        <label className={label}>
          Gender
          <select name="gender" required defaultValue="" className={input}>
            <option value="" disabled>
              Pick one
            </option>
            <Options options={GENDERS} />
          </select>
        </label>
        <label className={label}>
          Level (optional)
          <select name="level" defaultValue="" className={input}>
            <option value="">Prefer not to say</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Preferred area
          <select name="location" defaultValue="anywhere" className={input}>
            <option value="anywhere">Anywhere near FUT</option>
            {Object.entries(LOCATIONS).map(([id, loc]) => (
              <option key={id} value={id}>
                {loc.full}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={label}>
        Room you want to share
        <select name="room_type_pref" defaultValue="any" className={input}>
          <Options options={ROOM_TYPE_PREFS} />
        </select>
      </label>
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
        <label className={label}>
          Sleep
          <select name="sleep" required defaultValue="flexible" className={input}>
            <Options options={SLEEP_OPTIONS} />
          </select>
        </label>
        <label className={label}>
          Study
          <select name="study" required defaultValue="flexible" className={input}>
            <Options options={STUDY_OPTIONS} />
          </select>
        </label>
        <label className={label}>
          Cleanliness
          <select name="cleanliness" required defaultValue="normal" className={input}>
            <Options options={CLEANLINESS_OPTIONS} />
          </select>
        </label>
        <label className={label}>
          Social
          <select name="social" required defaultValue="visitors_ok" className={input}>
            <Options options={SOCIAL_OPTIONS} />
          </select>
        </label>
      </div>
      <label className={label}>
        Anything else? (optional)
        <textarea
          name="notes"
          rows={3}
          maxLength={1000}
          placeholder="e.g. I already have a mattress and a reading table. I need somewhere I can cook."
          className="w-full rounded-md border border-control-border bg-white px-3 py-2.5 text-base font-normal text-ink"
        />
      </label>
      <label className="flex items-start gap-2.5 text-sm leading-5 font-medium">
        <input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 flex-none accent-brand-700" />
        <span>
          I agree FUT Homes can contact me about roommate matching and introduce me to a matched
          student on WhatsApp.
        </span>
      </label>
      {error && (
        <p role="alert" className="rounded-md border-2 border-ink bg-white px-3 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex h-12 items-center justify-center rounded-md border-2 border-ink bg-brand-700 font-extrabold text-white disabled:opacity-60"
      >
        {pending ? "Sending…" : "Find me a roommate"}
      </button>
      <p className="text-xs leading-4 font-medium text-muted">
        Your details are never public. They are only shared with a matched student after you both
        agree. Matching is same-gender by default.
      </p>
    </form>
  );
}
