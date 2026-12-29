"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

// Daily tabs up front; the rest under "More" so the header stays calm
// on a phone. Bottom bar on mobile, inline nav on wider screens.
const PRIMARY = [
  { href: "/admin", label: "Home" },
  { href: "/admin/listings", label: "Listings" },
  { href: "/admin/agents", label: "Agents" },
  { href: "/admin/payments", label: "Payments" },
];
const MORE = [
  { href: "/admin/analytics", label: "Analytics", ownerOnly: true },
  { href: "/admin/it-applications", label: "IT applications" },
  { href: "/admin/roommates", label: "Roommates" },
  { href: "/admin/contacts", label: "Contact Book" },
  { href: "/admin/alerts", label: "Room alerts" },
  { href: "/admin/import", label: "Import from chat" },
  { href: "/admin/availability", label: "Availability check" },
  { href: "/admin/logins", label: "Agent logins", ownerOnly: true },
  { href: "/admin/team", label: "Team & access", ownerOnly: true },
  { href: "/refunds", label: "Refund policy" },
];

export default function AdminNav({ role = "owner" }: { role?: "owner" | "sub" }) {
  const pathname = usePathname();
  const primary = PRIMARY.filter((i) => role === "owner" || i.href !== "/admin/payments");
  const more = MORE.filter((i) => role === "owner" || !("ownerOnly" in i && i.ownerOnly));
  const [open, setOpen] = useState(false);
  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
  const moreActive = more.some((m) => isActive(m.href));

  const linkCls = (active: boolean) =>
    `flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full px-3 text-sm ${
      active ? "bg-neutral-900 font-semibold text-white" : "text-neutral-700 hover:bg-neutral-100"
    }`;
  // Mobile bottom bar: exactly five equal columns for the owner
  // (Home/Listings/Agents/Payments/More), four for sub-admin (no
  // Payments). Grid + min-w-0 means labels can never push "More"
  // off-screen — the old flex row clipped it on narrow phones.
  const mobileLinkCls = (active: boolean) =>
    `flex min-h-11 min-w-0 items-center justify-center rounded-full px-1 text-[13px] leading-none ${
      active ? "bg-neutral-900 font-semibold text-white" : "text-neutral-700 active:bg-neutral-100"
    }`;

  return (
    <>
      <nav className="hidden items-center gap-1 sm:flex" aria-label="Admin">
        {primary.map((item) => (
          <Link key={item.href} href={item.href} className={linkCls(isActive(item.href))}>
            {item.label}
          </Link>
        ))}
        <div className="relative">
          <button type="button" onClick={() => setOpen((v) => !v)} className={linkCls(moreActive)} aria-expanded={open}>
            More ▾
          </button>
          {open && (
            <div className="absolute right-0 z-30 mt-1 flex w-52 flex-col rounded-lg border border-neutral-200 bg-white p-1 shadow-lg">
              {more.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-md px-3 text-sm hover:bg-neutral-100"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </nav>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
        aria-label="Admin"
      >
        {open && (
          <div className="grid grid-cols-2 gap-1 border-b border-neutral-200 p-2">
            {more.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`flex min-h-11 min-w-0 items-center rounded-lg px-3 text-sm ${
                  isActive(item.href)
                    ? "bg-neutral-900 font-semibold text-white"
                    : "bg-neutral-50 text-neutral-700 active:bg-neutral-100"
                }`}
              >
                <span className="truncate">{item.label}</span>
              </Link>
            ))}
          </div>
        )}
        <div
          className={`grid gap-1 p-2 ${primary.length + 1 === 5 ? "grid-cols-5" : "grid-cols-4"}`}
        >
          {primary.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={mobileLinkCls(isActive(item.href))}
            >
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className={mobileLinkCls(moreActive || open)}
            aria-expanded={open}
          >
            <span className="truncate">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
