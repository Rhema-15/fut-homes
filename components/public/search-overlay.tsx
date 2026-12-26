"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Header search (2026-12-26, Rhema): tapping the search icon opens a
// typing box, not the picker. Students type in their own words —
// "self-contain in GK under 300k with water" — and /rooms turns the
// sentence into filters (lib/search-query.ts). Same open pattern as
// the site menu: dim backdrop, fast drop-in, Escape / tap-outside
// closes. Placeholder teaches what to type; chips finish the thought.
const SUGGESTIONS = [
  "Cheap rooms",
  "Shared room",
  "Self-contain in GK",
  "Under ₦250k",
  "Room with water",
  "Near Bosso",
];

export default function SearchOverlay() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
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

  const go = (value: string) => {
    const q = value.trim();
    setOpen(false);
    router.push(q ? `/rooms?q=${encodeURIComponent(q)}` : "/rooms");
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Search rooms"
        className="relative z-30 flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink bg-white text-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close search"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-10 cursor-default bg-ink/40"
          />
          <div className="menu-panel sticker fixed inset-x-[18px] top-[70px] z-30 rounded-[20px] bg-white p-3.5 text-ink sm:left-auto sm:right-[18px] sm:w-[440px]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                go(text);
              }}
              className="flex flex-col gap-3"
            >
              <label htmlFor="site-search" className="text-base leading-5 font-extrabold">
                What are you looking for?
              </label>
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                <input
                  id="site-search"
                  ref={inputRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Type what you want — e.g. self-contain in GK under 300k with water"
                  autoComplete="off"
                  enterKeyHint="search"
                  className="min-h-12 w-full rounded-full border-2 border-ink bg-bg pr-11 pl-4 text-[15px] font-medium text-ink placeholder:text-muted focus:outline-none"
                />
                {text && (
                  <button
                    type="button"
                    aria-label="Clear search text"
                    onClick={() => {
                      setText("");
                      inputRef.current?.focus();
                    }}
                    className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border-2 border-ink bg-white text-ink"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                      <path d="M5 5l14 14M19 5L5 19" />
                    </svg>
                  </button>
                )}
                </div>
                <button
                  type="submit"
                  className="flex min-h-12 flex-none items-center rounded-full border-2 border-ink bg-brand-700 px-4 text-sm font-extrabold text-white"
                >
                  Search
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => go(s)}
                    className="rounded-full border-2 border-ink bg-sticker-yellow px-3 py-1.5 text-[13px] leading-4 font-bold text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className="text-[13px] leading-4 font-medium text-muted">
                Say the area, room type and budget in your own words. We&apos;ll find rooms that match.
              </p>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
