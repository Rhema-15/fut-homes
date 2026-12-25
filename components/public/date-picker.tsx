"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// Calendar date picker, the way good sites do it (Airbnb / Google style):
// a field showing the chosen date; tap/click opens a pop-up calendar.
// Month arrows jump a month at a time, tapping the month name opens a
// month/year grid so nobody clicks 20 times to reach a far date.
// Past dates (before min) are greyed out and unpickable.
// Same on mobile and desktop. Value in/out is YYYY-MM-DD.

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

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
export function formatDate(v: string) {
  const p = parseYmd(v);
  if (!p) return v;
  return `${p.d} ${MONTHS[p.m - 1].slice(0, 3)} ${p.y}`;
}

export default function DatePicker({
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
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"days" | "months">("days");
  const today = new Date();
  const parsed = parseYmd(value) ?? {
    y: today.getFullYear(),
    m: today.getMonth() + 1,
    d: today.getDate(),
  };
  const [cursor, setCursor] = useState({ y: parsed.y, m: parsed.m });
  const rootRef = useRef<HTMLDivElement>(null);

  const minParsed = min ? parseYmd(min) : null;
  const firstYear = minParsed ? minParsed.y : today.getFullYear();
  const years = useMemo(
    () => Array.from({ length: 6 }, (_, i) => firstYear + i),
    [firstYear],
  );

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function openPicker() {
    setCursor({ y: parsed.y, m: parsed.m });
    setView("days");
    setOpen(true);
  }

  function moveMonth(delta: number) {
    setCursor((cur) => {
      const t = new Date(cur.y, cur.m - 1 + delta, 1);
      return { y: t.getFullYear(), m: t.getMonth() + 1 };
    });
  }

  const canPrev =
    !minParsed ||
    cursor.y > minParsed.y ||
    (cursor.y === minParsed.y && cursor.m > minParsed.m);

  const firstDow = new Date(cursor.y, cursor.m - 1, 1).getDay();
  const total = daysInMonth(cursor.y, cursor.m);
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ];

  function pick(day: number) {
    const next = toYmd(cursor.y, cursor.m, day);
    if (min && next < min) return;
    onChange(next);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${formatDate(value)}. Change date`}
        className="flex min-h-12 w-full items-center justify-between rounded-md border border-control-border bg-white px-3 text-left text-base font-semibold text-ink"
      >
        <span>{formatDate(value)}</span>
        <span aria-hidden className="text-brand-700">📅</span>
      </button>
      <input type="hidden" name={name} value={value} />

      {open && (
        <div
          role="dialog"
          aria-label={`Choose ${label.toLowerCase()} date`}
          className="absolute inset-x-0 top-full z-30 mt-2 rounded-2xl border-2 border-ink bg-white p-4 shadow-[5px_5px_0_#160B33] sm:inset-x-auto sm:w-[320px]"
        >
          {view === "days" ? (
            <>
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Previous month"
                  disabled={!canPrev}
                  onClick={() => moveMonth(-1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink bg-white font-extrabold text-ink disabled:opacity-25"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => setView("months")}
                  aria-label="Choose month and year"
                  className="rounded-lg px-2 py-1 text-base font-extrabold text-ink hover:bg-brand-50"
                >
                  {MONTHS[cursor.m - 1]} {cursor.y} ▾
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => moveMonth(1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink bg-white font-extrabold text-ink"
                >
                  ›
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted">
                {DAYS.map((d) => (
                  <span key={d} className="py-1">{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((day, i) => {
                  if (day === null) return <span key={`x-${i}`} />;
                  const ymd = toYmd(cursor.y, cursor.m, day);
                  const disabled = !!min && ymd < min;
                  const selected = ymd === value;
                  return (
                    <button
                      key={ymd}
                      type="button"
                      disabled={disabled}
                      onClick={() => pick(day)}
                      aria-label={formatDate(ymd)}
                      aria-pressed={selected}
                      className={`flex aspect-square items-center justify-center rounded-full text-sm font-semibold ${
                        selected
                          ? "bg-brand-700 font-extrabold text-white"
                          : disabled
                            ? "text-muted/35"
                            : "text-ink hover:bg-brand-50"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <p className="mb-3 text-base font-extrabold text-ink">
                Pick month &amp; year
              </p>
              <div className="flex flex-col gap-4">
                {years.map((y) => (
                  <div key={y}>
                    <p className="mb-1.5 text-sm font-extrabold text-muted">{y}</p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {MONTHS.map((mName, i) => {
                        const m = i + 1;
                        const disabled =
                          !!minParsed &&
                          (y < minParsed.y ||
                            (y === minParsed.y && m < minParsed.m));
                        const current = y === cursor.y && m === cursor.m;
                        return (
                          <button
                            key={mName}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              setCursor({ y, m });
                              setView("days");
                            }}
                            className={`rounded-lg border px-1 py-2 text-sm font-semibold ${
                              current
                                ? "border-brand-700 bg-brand-700 font-extrabold text-white"
                                : disabled
                                  ? "border-transparent text-muted/35"
                                  : "border-control-border text-ink hover:bg-brand-50"
                            }`}
                          >
                            {mName.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
