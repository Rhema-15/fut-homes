"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// IT rooms promotion popup: shows once per browser session when a
// visitor enters the site, whatever they came for (Rhema's retest:
// 7-day quiet period meant it never came back). Dismissing (X, "No
// thanks", or tapping Apply) hides it for that session only — a new
// visit shows it again. Never on /it-rooms itself or admin (this only
// mounts in the public layout). People who already applied never see
// it again (permanent, localStorage).
const DISMISSED_KEY = "futhomes:it-promo-dismissed";
const APPLIED_KEY = "futhomes:it-applied";

export default function ItPromoPopup() {
  const pathname = usePathname();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (pathname?.startsWith("/it-rooms")) return;
    try {
      if (localStorage.getItem(APPLIED_KEY)) return;
      if (sessionStorage.getItem(DISMISSED_KEY)) return;
    } catch {
      return; // storage blocked: don't nag
    }
    const timer = setTimeout(() => setShow(true), 1500);
    return () => clearTimeout(timer);
  }, [pathname]);

  function dismiss() {
    setShow(false);
    try {
      sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  if (!show) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Going for IT? Rent out your room"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-overlay p-4 sm:items-center"
      onClick={dismiss}
    >
      <div
        className="sticker relative w-full max-w-[420px] overflow-hidden rounded-[22px] bg-brand-700 p-6 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div aria-hidden className="absolute -top-10 -right-10 h-32 w-32 rounded-full border-2 border-ink bg-sticker-pink" />
        <button
          type="button"
          aria-label="Close"
          onClick={dismiss}
          className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 border-ink bg-white text-base font-extrabold text-ink"
        >
          ✕
        </button>
        <div className="relative flex flex-col gap-3">
          <span className="w-fit -rotate-2 rounded-lg border-2 border-ink bg-sticker-yellow px-3 py-1 text-sm font-extrabold text-ink shadow-[3px_3px_0_#160b33]">
            Going for IT?
          </span>
          <h2 className="text-[30px] leading-[1.05] font-extrabold tracking-[-0.02em]">
            Your room can earn while you&apos;re away.
          </h2>
          <p className="text-[15px] leading-6 text-on-dark-muted">
            Away for 6 months? Rent your room to another student through FUT Homes and get paid.
            Apply in 5 minutes.
          </p>
          <Link
            href="/it-rooms"
            onClick={dismiss}
            className="mt-1 flex h-[52px] items-center justify-center rounded-md border-2 border-ink bg-sticker-yellow font-extrabold text-ink shadow-[3px_3px_0_#160b33]"
          >
            Rent out my room
          </Link>
          <button type="button" onClick={dismiss} className="py-1 text-sm font-semibold text-on-dark-muted underline">
            No thanks
          </button>
        </div>
      </div>
    </div>
  );
}
