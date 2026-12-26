"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// Site menu (2026-12-26): every feature at a glance. Purple panel per
// Rhema; designer spec: search stays in header, For agents moves in,
// four money features big, trust links compact, roommate New sticker.
const BIG = [
  { href: "/rooms", title: "Browse rooms", sub: null as string | null, tile: "bg-sticker-yellow", icon: "house", isNew: false },
  { href: "/roommates", title: "Find a roommate", sub: "Split a room, split the rent", tile: "bg-sticker-pink", icon: "people", isNew: true },
  { href: "/request", title: "Request a room", sub: "Your budget, your area — we alert you", tile: "bg-sticker-mint", icon: "bell", isNew: false },
  { href: "/it-rooms", title: "Rent your room (IT)", sub: "Going for IT? Earn from your empty room", tile: "bg-brand-50", icon: "key", isNew: false },
];

const SMALL = [
  { href: "/how-it-works", title: "How it works" },
  { href: "/refunds", title: "Refund policy" },
  { href: "/how-it-works#safety", title: "Safety tips" },
  { href: "/report", title: "Report a problem" },
  { href: "/for-agents", title: "For agents" },
];

function MenuIcon({ kind }: { kind: string }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (kind === "house")
    return (
      <svg {...common}>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v11h14V9" />
        <path d="M9 20v-6h6v6" />
      </svg>
    );
  if (kind === "people")
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M3 20c0-3.3 2.7-5 6-5s6 1.7 6 5" />
        <path d="M16 5.5a3.5 3.5 0 0 1 0 6" />
        <path d="M18.5 15.4c1.7.7 2.5 2.2 2.5 4.6" />
      </svg>
    );
  if (kind === "bell")
    return (
      <svg {...common}>
        <path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15z" />
        <path d="M10 21a2.2 2.2 0 0 0 4 0" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="8" cy="15" r="4.5" />
      <path d="m11.2 11.8 8.3-8.3" />
      <path d="M16 7l3 3" />
      <path d="M13.5 9.5l2.5 2.5" />
    </svg>
  );
}

export default function SiteMenu({ roomsCount }: { roomsCount: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Menu"
        className="relative z-30 flex min-h-10 items-center gap-2 rounded-full border-2 border-ink bg-white px-3.5 text-sm font-bold text-ink"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M5 5l14 14M19 5L5 19" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
        </svg>
        Menu
      </button>

      {open && (
        <>
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-10 cursor-default bg-ink/40"
        />
        <nav
          aria-label="Site menu"
          className="group menu-panel sticker absolute top-[calc(100%+10px)] right-0 z-30 w-[min(92vw,400px)] overflow-hidden rounded-[20px] bg-brand-700 p-3 text-white transition-colors min-[1100px]:bg-white min-[1100px]:text-ink min-[1100px]:hover:bg-brand-700 min-[1100px]:hover:text-white min-[1100px]:focus-within:bg-brand-700 min-[1100px]:focus-within:text-white"
        >
          <div className="flex flex-col">
            {BIG.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={"flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-white/10 min-[1100px]:hover:bg-ink/5 min-[1100px]:group-hover:hover:bg-white/10 " + (i > 0 ? "border-t border-white/15 min-[1100px]:border-ink/10 min-[1100px]:group-hover:border-white/15" : "")}
              >
                <span className={"flex h-11 w-11 flex-none items-center justify-center rounded-xl border-2 border-ink text-ink " + item.tile}>
                  <MenuIcon kind={item.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-base leading-5 font-extrabold">
                    {item.title}
                    {item.isNew && (
                      <span className="rounded-md border-2 border-ink bg-sticker-yellow px-1.5 text-[11px] leading-4 font-extrabold text-ink">
                        New
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-[13px] leading-4 font-medium text-white/75 min-[1100px]:text-ink/60 min-[1100px]:group-hover:text-white/75 min-[1100px]:group-focus-within:text-white/75">
                    {item.href === "/rooms" ? `${roomsCount} available now` : item.sub}
                  </span>
                </span>
                <span aria-hidden="true" className="text-lg font-extrabold">→</span>
              </Link>
            ))}
          </div>

          <div className="mt-2 border-t-2 border-white/25 min-[1100px]:border-ink/15 min-[1100px]:group-hover:border-white/25 pt-1.5">
            {SMALL.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between rounded-xl px-2 py-2 text-[15px] leading-5 font-bold hover:bg-white/10 min-[1100px]:hover:bg-ink/5 min-[1100px]:group-hover:hover:bg-white/10"
              >
                {item.title}
                <span aria-hidden="true" className="text-white/60 min-[1100px]:text-ink/40 min-[1100px]:group-hover:text-white/60">→</span>
              </Link>
            ))}
          </div>

          <a
            href="https://wa.me/2349133615232"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 flex min-h-11 items-center justify-center rounded-full border-2 border-ink bg-sticker-yellow px-4 text-sm font-extrabold text-ink"
          >
            Chat on WhatsApp — 09133615232
          </a>
        </nav>
        </>
      )}
    </div>
  );
}
