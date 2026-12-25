"use client";

import { useEffect, useRef } from "react";

// Slide-to-pick date, like Muse's registration date picker: three
// scrollable columns (day / month / year) on one line, snap scrolling,
// the middle row is the chosen value. Replaces the native date input
// students hate. Value in/out is YYYY-MM-DD.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ITEM_H = 40; // px per row; 3 rows visible

function pad(n: number) {
  return String(n).padStart(2, "0");
}
export function toYmd(y: number, m: number, d: number) {
  return `${y}-${pad(m)}-${pad(d)}`;
}
export function parseYmd(v: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}
function daysInMonth(y: number, m: number) {
  return new Date(y, m, 0).getDate();
}

function Column({
  items,
  index,
  onPick,
  label,
  wide,
}: {
  items: string[];
  index: number;
  onPick: (i: number) => void;
  label: string;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const target = useRef(index);

  // Keep the column scrolled to the chosen value (mount + outside changes).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    target.current = index;
    if (Math.abs(el.scrollTop - index * ITEM_H) > 2) {
      el.scrollTo({ top: index * ITEM_H, behavior: "auto" });
    }
  }, [index, items.length]);

  // Desktop: mouse wheel over a column steps one value per notch.
  // The page must not scroll instead, so this is a non-passive listener.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      const next = Math.min(items.length - 1, Math.max(0, target.current + dir));
      if (next !== target.current) {
        target.current = next;
        el?.scrollTo({ top: next * ITEM_H, behavior: "smooth" });
        onPick(next);
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [items.length, onPick]);

  function handleScroll() {
    const el = ref.current;
    if (!el) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM_H)));
      if (i !== target.current) onPick(i);
    }, 90);
  }

  return (
    <div className={`relative ${wide ? "flex-[1.4]" : "flex-1"}`}>
      <button
        type="button"
        aria-label={`Previous ${label}`}
        onClick={() => {
          const next = Math.max(0, target.current - 1);
          if (next !== target.current) {
            target.current = next;
            ref.current?.scrollTo({ top: next * ITEM_H, behavior: "smooth" });
            onPick(next);
          }
        }}
        className="absolute inset-x-0 top-0 z-20 hidden h-6 items-center justify-center text-xs font-extrabold text-brand-700 hover:text-ink [@media(hover:hover)]:flex"
      >
        ▲
      </button>
      <button
        type="button"
        aria-label={`Next ${label}`}
        onClick={() => {
          const next = Math.min(items.length - 1, target.current + 1);
          if (next !== target.current) {
            target.current = next;
            ref.current?.scrollTo({ top: next * ITEM_H, behavior: "smooth" });
            onPick(next);
          }
        }}
        className="absolute inset-x-0 bottom-0 z-20 hidden h-6 items-center justify-center text-xs font-extrabold text-brand-700 hover:text-ink [@media(hover:hover)]:flex"
      >
        ▼
      </button>
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      onScroll={handleScroll}
      className="no-scrollbar relative h-[120px] snap-y snap-mandatory overflow-y-auto overscroll-contain"
      style={{ scrollbarWidth: "none" }}
    >
      <div style={{ height: ITEM_H }} aria-hidden />
      {items.map((text, i) => (
        <button
          key={`${text}-${i}`}
          type="button"
          role="option"
          aria-selected={i === index}
          onClick={() => {
            target.current = i;
            ref.current?.scrollTo({ top: i * ITEM_H, behavior: "smooth" });
            if (i !== index) onPick(i);
          }}
          className={`flex w-full snap-center items-center justify-center text-base transition-colors ${
            i === index ? "font-extrabold text-ink" : "font-medium text-muted/60"
          }`}
          style={{ height: ITEM_H }}
        >
          {text}
        </button>
      ))}
      <div style={{ height: ITEM_H }} aria-hidden />
    </div>
    </div>
  );
}

export default function DateSlidePicker({
  name,
  value,
  onChange,
  min,
  label,
}: {
  name: string;
  value: string; // YYYY-MM-DD
  onChange: (v: string) => void;
  min?: string; // YYYY-MM-DD, earliest allowed
  label: string;
}) {
  const today = new Date();
  const parsed = parseYmd(value) ?? { y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() };
  const minParsed = min ? parseYmd(min) : null;
  const firstYear = minParsed ? minParsed.y : today.getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => firstYear + i);
  const yearIndex = Math.min(years.length - 1, Math.max(0, parsed.y - firstYear));
  const year = years[yearIndex];
  const month = Math.min(12, Math.max(1, parsed.m));
  const maxDay = daysInMonth(year, month);
  const day = Math.min(maxDay, Math.max(1, parsed.d));

  function emit(y: number, m: number, d: number) {
    const clampedDay = Math.min(daysInMonth(y, m), Math.max(1, d));
    let next = toYmd(y, m, clampedDay);
    if (min && next < min) next = min;
    if (next !== value) onChange(next);
  }

  return (
    <div className="relative overflow-hidden rounded-md border border-control-border bg-white">
      {/* Highlight band on the middle (chosen) row */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-2 top-1/2 z-0 -translate-y-1/2 rounded-lg border-[1.5px] border-brand-700 bg-brand-50"
        style={{ height: ITEM_H }}
      />
      <div className="relative z-10 flex">
        <Column
          label={`${label} day`}
          items={Array.from({ length: maxDay }, (_, i) => String(i + 1))}
          index={day - 1}
          onPick={(i) => emit(year, month, i + 1)}
        />
        <Column
          label={`${label} month`}
          items={MONTHS}
          index={month - 1}
          onPick={(i) => emit(year, i + 1, day)}
          wide
        />
        <Column
          label={`${label} year`}
          items={years.map(String)}
          index={yearIndex}
          onPick={(i) => emit(years[i], month, day)}
        />
      </div>
      <input type="hidden" name={name} value={toYmd(year, month, day)} />
    </div>
  );
}
