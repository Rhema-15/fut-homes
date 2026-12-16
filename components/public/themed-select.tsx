"use client";

import { useEffect, useRef, useState } from "react";

export type SelectOption = { value: string; label: string; hint?: string };

// A drop-down in the site's own style: one big tap target, then a list that
// opens right under the field (or above it, if there's no room below).
// Works with a plain form (a hidden input carries the value).
export default function ThemedSelect({
  name,
  label,
  title,
  options,
  value,
  onChange,
}: {
  name: string;
  label: string;
  title: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [upward, setUpward] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];

  function toggle() {
    if (!open && buttonRef.current) {
      const r = buttonRef.current.getBoundingClientRect();
      const below = window.innerHeight - r.bottom;
      setUpward(below < 260 && r.top > below);
    }
    setOpen((o) => !o);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onOutside = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    selectedRef.current?.focus({ preventScroll: true });
    selectedRef.current?.scrollIntoView({ block: "nearest" });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative flex flex-col gap-1">
      <span className="text-[13px] font-bold">{label}</span>
      <input type="hidden" name={name} value={value} />
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={
          "flex min-h-12 w-full items-center justify-between gap-2 rounded-[12px] border-2 border-ink bg-white px-3 text-left text-[15px] font-semibold text-ink " +
          (open ? "outline-2 outline-offset-2 outline-brand-700" : "")
        }
      >
        <span className="truncate">{current?.label}</span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={"flex-none transition-transform " + (open ? "rotate-180" : "")}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={title}
          className={
            "absolute left-0 z-40 max-h-[min(320px,60vh)] w-full min-w-[200px] overflow-y-auto overscroll-contain rounded-[14px] border-2 border-ink bg-white py-1 shadow-sticker " +
            (upward ? "bottom-[52px]" : "top-full mt-1.5")
          }
        >
          {options.map((o) => {
            const selected = o.value === value;
            return (
              <li key={o.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  ref={selected ? selectedRef : undefined}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className={
                    "flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[15px] text-ink hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none " +
                    (selected ? "bg-brand-50 font-extrabold" : "font-semibold")
                  }
                >
                  <span>
                    {o.label}
                    {o.hint && <span className="ml-2 text-sm font-medium text-muted">{o.hint}</span>}
                  </span>
                  {selected && <span aria-hidden="true">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
