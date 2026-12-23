"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { checkPayment, simulatePayment } from "./actions";

// Countdown, copy button, "I've paid" check and gentle polling while the
// student makes the transfer in their bank app.
export default function TransferClient({
  reference,
  accountNumber,
  expiresAt,
  testMode,
}: {
  reference: string;
  accountNumber: string;
  expiresAt: string | null;
  testMode: boolean;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const done = useRef(false);

  const handle = (status: string) => {
    if (done.current) return;
    if (status === "paid") {
      done.current = true;
      router.push(`/receipt/${reference}`);
    } else if (status === "failed") {
      done.current = true;
      setMessage("This payment didn't go through — the account may have expired. No money was taken by FUT Homes. If you did transfer, message us on WhatsApp with your proof.");
    }
  };

  // Poll every 15 seconds; the webhook may also confirm it meanwhile.
  useEffect(() => {
    const timer = setInterval(async () => {
      if (done.current) return;
      const result = await checkPayment(reference).catch(() => null);
      if (result) handle(result.status);
    }, 15_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage(`Copy didn't work — the account number is ${accountNumber}`);
    }
  };

  const check = async () => {
    setChecking(true);
    setMessage(null);
    const result = await checkPayment(reference).catch(() => null);
    setChecking(false);
    if (!result || result.status === "pending") {
      setMessage("Not confirmed yet. Bank transfers can take a few minutes — keep this page open and we'll keep checking.");
    } else {
      handle(result.status);
    }
  };

  const simulate = async () => {
    setChecking(true);
    setMessage(null);
    const result = await simulatePayment(reference).catch(() => null);
    setChecking(false);
    if (result) handle(result.status);
    if (!result || result.status === "pending") setMessage("Simulation didn't confirm yet — tap \"I've paid\" in a moment.");
  };

  const expired = secondsLeft !== null && secondsLeft <= 0;
  const countdown =
    secondsLeft === null ? null : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <div className="flex flex-col gap-3">
      {countdown && (
        <p className={`text-center text-sm font-bold ${expired ? "text-error" : "text-muted"}`}>
          {expired
            ? "This account has expired. If you already transferred, tap \"I've paid\" below. Otherwise go back and start again."
            : `This account expires in ${countdown}. Transfer before then.`}
        </p>
      )}
      <button
        type="button"
        onClick={copy}
        className="flex min-h-12 items-center justify-center rounded-md border-2 border-ink bg-white px-4 text-[15px] font-extrabold text-ink"
      >
        {copied ? "Account number copied ✓" : "Copy account number"}
      </button>
      <button
        type="button"
        onClick={check}
        disabled={checking}
        className="sticker flex h-[52px] items-center justify-center rounded-md bg-brand-700 px-4 text-[16px] font-extrabold text-white disabled:opacity-70"
      >
        {checking ? "Checking…" : "I've paid — check"}
      </button>
      {message && (
        <p role="alert" className="rounded-md border-2 border-ink bg-white px-3 py-2 text-sm font-bold">
          {message}
        </p>
      )}
      {testMode && (
        <button
          type="button"
          onClick={simulate}
          disabled={checking}
          className="flex min-h-12 items-center justify-center rounded-md border-2 border-dashed border-ink bg-sticker-yellow px-4 text-sm font-extrabold text-ink disabled:opacity-70"
        >
          Test mode: simulate payment
        </button>
      )}
      <p className="text-center text-xs font-medium text-muted">
        Keep this page open after transferring — it moves to your receipt by itself once the money lands.
      </p>
    </div>
  );
}
