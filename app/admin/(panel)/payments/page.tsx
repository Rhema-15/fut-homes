import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin-role";
import { createClient } from "@/lib/supabase/server";
import { formatNaira } from "@/lib/options";
import { type Payment, KIND_LABEL, receiptNumber } from "@/lib/payments";
import { paidDate, phoneDisplay, roomLine } from "@/lib/receipt";
import { emailReceipt, setAgentPaid } from "./actions";
import { emailEnabled } from "@/lib/email";

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  await connection();
  if ((await currentAdmin()).role !== "owner") redirect("/admin");
  const params = await searchParams;
  const show = params.show === "all" ? "all" : "paid";
  const q = (typeof params.q === "string" ? params.q : "").trim().toLowerCase().slice(0, 80);
  const supabase = await createClient();
  let query = supabase.from("payments").select("*").order("created_at", { ascending: false }).limit(200);
  if (show === "paid") query = query.eq("status", "paid");
  const { data, error } = await query;

  if (error) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Payments</h1>
        <p className="rounded-md bg-amber-50 p-3 text-sm">
          Payments aren&apos;t set up in the database yet. Run <strong>supabase/migrations/014_payments.sql</strong> in Supabase
          (SQL Editor → New query → paste → Run), then reload.
        </p>
      </div>
    );
  }

  const allPayments = (data ?? []) as Payment[];
  const payments = q
    ? allPayments.filter((p) =>
        [p.student_name, p.student_email, p.student_phone, p.reference, receiptNumber(p.receipt_no), p.room_snapshot?.title]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      )
    : allPayments;
  const paid = payments.filter((p) => p.status === "paid");
  const isTest = (p: Payment) => new Date(p.created_at) < new Date("2026-12-24T00:00:00+01:00");
  const owedToAgents = paid.filter((p) => p.kind === "move_in" && !p.agent_paid_at && !isTest(p));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold">Payments</h1>
        <div className="flex gap-3 text-sm">
          <Link href="/admin/payments" className={show === "paid" ? "font-semibold" : "text-neutral-600 hover:underline"}>
            Paid
          </Link>
          <Link href="/admin/payments?show=all" className={show === "all" ? "font-semibold" : "text-neutral-600 hover:underline"}>
            All attempts
          </Link>
        </div>
      </div>

      <form method="get" className="flex gap-2">
        {show === "all" && <input type="hidden" name="show" value="all" />}
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, phone, email, receipt FH-…"
          className="h-11 flex-1 rounded-md border border-neutral-300 bg-white px-3 text-base"
        />
        <button type="submit" className="rounded-md bg-neutral-900 px-4 text-sm font-medium text-white">
          Search
        </button>
        {q && (
          <Link href={show === "all" ? "/admin/payments?show=all" : "/admin/payments"} className="flex items-center text-sm underline">
            Clear
          </Link>
        )}
      </form>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-md border border-neutral-200 p-3">
          <p className="text-neutral-600">Received (shown)</p>
          <p className="text-xl font-semibold">{formatNaira(paid.filter((p) => !isTest(p)).reduce((s, p) => s + p.amount, 0))}</p>
        </div>
        <div className="rounded-md border border-neutral-200 p-3">
          <p className="text-neutral-600">Move-ins not yet paid to agent</p>
          <p className="text-xl font-semibold">{owedToAgents.length}</p>
        </div>
      </div>

      {payments.length === 0 && <p className="text-neutral-600">{q ? `No payments match “${q}”.` : "No payments yet."}</p>}

      <ul className="flex flex-col gap-3">
        {payments.map((p) => (
          <li key={p.id} className="flex flex-col gap-1.5 rounded-md border border-neutral-200 p-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">
                {formatNaira(p.amount)} · {KIND_LABEL[p.kind]}
                {isTest(p) && (
                  <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">TEST</span>
                )}
              </span>
              <span
                className={
                  "rounded px-2 py-0.5 text-xs font-semibold " +
                  (p.status === "paid" ? "bg-green-100 text-green-800" : p.status === "failed" ? "bg-red-100 text-red-800" : "bg-neutral-100 text-neutral-700")
                }
              >
                {p.status === "paid" ? receiptNumber(p.receipt_no) : p.status === "failed" ? "Failed" : "Not paid (abandoned or waiting)"}
              </span>
            </div>
            <p>
              {roomLine(p)} · Listing #{p.room_snapshot.code}
              {p.room_snapshot.agent_name ? ` · Agent: ${p.room_snapshot.agent_name}` : ""}
            </p>
            <p className="text-neutral-600">
              {p.student_name} ·{" "}
              <a className="underline" href={`https://wa.me/${p.student_phone.startsWith("234") ? p.student_phone : "234" + p.student_phone.replace(/^0/, "")}`} target="_blank" rel="noopener noreferrer">
                {phoneDisplay(p.student_phone)}
              </a>{" "}
              · {p.student_email}
            </p>
            <p className="text-neutral-500">{p.status === "paid" ? `Paid ${paidDate(p.paid_at)}` : `Started ${paidDate(p.created_at)}`}</p>
            {p.kind === "move_in" && p.room_snapshot.availability_confirmation && (
              <p
                className={
                  p.room_snapshot.availability_confirmation === "confirmed_by_fut_homes"
                    ? "font-semibold text-green-800"
                    : "font-semibold text-amber-800"
                }
              >
                Availability:{" "}
                {p.room_snapshot.availability_confirmation === "confirmed_by_fut_homes"
                  ? "student said FUT Homes confirmed it"
                  : "student paid without confirmation (₦3,000 deduction if unavailable)"}
              </p>
            )}
            {p.admin_note && <p className="rounded bg-red-100 px-2 py-1 font-semibold text-red-800">⚠️ {p.admin_note}</p>}
            {p.status === "paid" && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a href={`/receipt/${p.reference}`} target="_blank" rel="noopener noreferrer" className="underline">
                  Receipt
                </a>
                {emailEnabled() && (
                  <form action={emailReceipt.bind(null, p.id)}>
                    <button type="submit" className="underline">
                      {p.emailed_at ? "Emailed ✓ (send again)" : "Email receipt"}
                    </button>
                  </form>
                )}
                {p.listing_id && (
                  <Link href={`/admin/listings/${p.listing_id}`} className="underline">
                    Room
                  </Link>
                )}
                {p.kind === "move_in" && (
                  <form action={setAgentPaid.bind(null, p.id, !p.agent_paid_at)} className="ml-auto">
                    <button
                      type="submit"
                      className={
                        "rounded-md px-3 py-1.5 text-xs font-semibold " +
                        (p.agent_paid_at ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900")
                      }
                    >
                      {p.agent_paid_at ? `Agent paid ${paidDate(p.agent_paid_at).split(" at")[0]} (undo)` : "Mark agent paid"}
                    </button>
                  </form>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
