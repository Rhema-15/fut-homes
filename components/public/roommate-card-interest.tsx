"use client";

import { useState } from "react";

// Show interest in a public roommate card. Contact stays through
// FUT Homes (SpareRoom pattern): we record the interest in admin,
// then hand the student to FUT Homes WhatsApp with details pre-typed.
// The room owner's name/number are never exposed.
export default function RoommateCardInterest({
  cardId,
  summary,
  whatsappUrl,
}: {
  cardId: string;
  summary: string;
  whatsappUrl: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/roommates/interest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          card_id: cardId,
          name: String(fd.get("name") ?? ""),
          whatsapp: String(fd.get("whatsapp") ?? ""),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not send. Try WhatsApp instead.");
      setDone(true);
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <p className="rounded-md bg-sticker-mint px-3 py-2.5 text-sm font-bold">
        Interest sent to FUT Homes. We opened WhatsApp for you — send the message there and we
        will take it from there.
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-11 w-full items-center justify-center rounded-md border-2 border-ink bg-brand-700 font-extrabold text-white"
      >
        Show interest
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2" aria-label={`Show interest: ${summary}`}>
      <input
        name="name"
        required
        minLength={2}
        placeholder="Your name"
        className="h-11 w-full rounded-md border border-control-border bg-white px-3 text-base"
      />
      <input
        name="whatsapp"
        required
        inputMode="tel"
        placeholder="Your WhatsApp number"
        className="h-11 w-full rounded-md border border-control-border bg-white px-3 text-base"
      />
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex h-11 w-full items-center justify-center rounded-md border-2 border-ink bg-brand-700 font-extrabold text-white disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send to FUT Homes on WhatsApp"}
      </button>
      <p className="text-xs font-medium text-muted">
        FUT Homes receives your interest first. The student with the room does not get your number
        until you both agree.
      </p>
    </form>
  );
}
