"use client";

import { useState } from "react";
import { FUT_HOMES_WHATSAPP, whatsappLink } from "@/lib/contact";

const REASONS = [
  "Room no longer available",
  "Room not as described",
  "I changed my mind",
  "Inspection problem",
  "I paid twice / wrong amount",
  "Something else",
];

// No database: the request opens a WhatsApp chat to FUT Homes with
// everything already typed in. The student just presses send.
export default function RefundForm() {
  const [reason, setReason] = useState(REASONS[0]);
  const [receipt, setReceipt] = useState("");
  const [name, setName] = useState("");
  const [bank, setBank] = useState("");
  const [account, setAccount] = useState("");
  const [details, setDetails] = useState("");

  const message = [
    "Refund request for FUT Homes",
    `Reason: ${reason}`,
    receipt.trim() ? `Receipt reference: ${receipt.trim()}` : null,
    name.trim() ? `Name on payment: ${name.trim()}` : null,
    bank.trim() || account.trim() ? `Refund account: ${bank.trim()} ${account.trim()}`.trim() : null,
    details.trim() ? `Details: ${details.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const input =
    "h-12 rounded-md border border-control-border bg-white px-3 text-base font-normal";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        window.location.href = whatsappLink(FUT_HOMES_WHATSAPP, message);
      }}
      className="flex flex-col gap-5"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Why are you requesting a refund?</legend>
        {REASONS.map((r) => (
          <label
            key={r}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-control-border bg-white px-3 has-[:checked]:border-[1.5px] has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50"
          >
            <input
              type="radio"
              name="reason"
              value={r}
              checked={reason === r}
              onChange={() => setReason(r)}
              className="h-4 w-4 accent-brand-700"
            />
            <span>{r}</span>
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-2 text-sm font-semibold">
        Receipt reference
        <input
          value={receipt}
          onChange={(e) => setReceipt(e.target.value)}
          placeholder="e.g. FH-000123"
          required
          className={input}
        />
        <span className="text-xs font-normal text-muted">On your receipt email, starting with FH-.</span>
      </label>

      <label className="flex flex-col gap-2 text-sm font-semibold">
        Full name (as on the payment)
        <input value={name} onChange={(e) => setName(e.target.value)} required className={input} />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Bank
          <input value={bank} onChange={(e) => setBank(e.target.value)} placeholder="e.g. Opay" required className={input} />
        </label>
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Account number
          <input
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            inputMode="numeric"
            required
            className={input}
          />
        </label>
      </div>
      <p className="-mt-3 text-xs text-muted">
        For your security, refunds are only sent to an account in the same name as the person who paid.
      </p>

      <label className="flex flex-col gap-2 text-sm font-semibold">
        Anything else we should know?
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          rows={3}
          className="rounded-md border border-control-border bg-white px-3 py-2 text-base font-normal"
        />
      </label>

      <button
        type="submit"
        className="flex h-[52px] items-center justify-center gap-2 rounded-md bg-whatsapp font-semibold text-white active:bg-whatsapp-pressed"
      >
        Send refund request on WhatsApp
      </button>
      <p className="text-sm text-muted">
        This opens WhatsApp with your request typed in. Just press send. Approved refunds are processed within
        3–5 working days.
      </p>
    </form>
  );
}
