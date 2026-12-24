import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NeedsChecking from "@/components/admin/needs-checking";
import { currentAdmin } from "@/lib/admin-role";

export const instant = false;

export const metadata: Metadata = {
  title: "Admin · FUT Homes",
  robots: { index: false },
};

export default async function AdminPage() {
  await connection();
  const supabase = await createClient();
  const [{ data: userData }, agents, listings, available, paidPayments, refundFlags] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("agents").select("id", { count: "exact", head: true }),
    supabase.from("listings").select("id", { count: "exact", head: true }),
    supabase
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("status", "available"),
    supabase
      .from("payments")
      .select("amount, created_at")
      .eq("status", "paid")
      // Live payments only: test-mode payments before go-live (2026-12-24)
      // are not real money and must not count as received.
      .gte("created_at", "2026-12-24T00:00:00+01:00"),
    supabase
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("status", "paid")
      .ilike("admin_note", "%refund%"),
  ]);

  const received = (paidPayments.data ?? []).reduce((s, p) => s + (p.amount ?? 0), 0);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const paidToday = (paidPayments.data ?? []).filter(
    (p) => "created_at" in p && new Date(p.created_at as string) >= todayStart,
  );
  const isOwner = (await currentAdmin()).role === "owner";
  const stats = [
    { label: "Available rooms", value: available.count ?? 0 },
    { label: "Listings", value: listings.count ?? 0 },
    { label: "Agents", value: agents.count ?? 0 },
    ...(isOwner
      ? [
          { label: "Received (all time)", value: `₦${received.toLocaleString("en-NG")}` },
          {
            label: "Paid today",
            value: `${paidToday.length} · ₦${paidToday.reduce((s, p) => s + (p.amount ?? 0), 0).toLocaleString("en-NG")}`,
          },
        ]
      : []),
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="mt-1 text-sm text-neutral-500">Logged in as {userData.user?.email}</p>

      {isOwner && (refundFlags.count ?? 0) > 0 && (
        <Link
          href="/admin/payments"
          className="mt-6 block rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800"
        >
          ⚠️ {refundFlags.count} paid payment{refundFlags.count === 1 ? "" : "s"} flagged for refund — tap to review
        </Link>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-neutral-200 p-3">
            <dt className="text-xs text-neutral-500">{s.label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/admin/agents/new" className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
          Add agent
        </Link>
        <Link href="/admin/listings/new" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium">
          Add listing
        </Link>
        <Link href="/admin/listings/bulk" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium">
          Bulk add rooms
        </Link>
        <Link href="/refunds" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium">
          Refund policy
        </Link>
      </div>

      <NeedsChecking />

      {(agents.error || listings.error) && (
        <p className="mt-6 text-sm text-red-600">
          Couldn&apos;t load data. Has the Day 2 database setup been run in Supabase?
        </p>
      )}
    </div>
  );
}
