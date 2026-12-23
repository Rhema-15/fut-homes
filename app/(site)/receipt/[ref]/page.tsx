import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatNaira } from "@/lib/options";
import { KIND_LABEL, finalizePayment, receiptNumber } from "@/lib/payments";
import { channelLabel, paidDate, phoneDisplay, roomLine } from "@/lib/receipt";
import { FUT_HOMES_WHATSAPP, whatsappLink } from "@/lib/contact";

export const instant = false;
export const metadata: Metadata = { title: "Your receipt", robots: { index: false, follow: false } };

export default async function ReceiptPage({ params }: PageProps<"/receipt/[ref]">) {
  await connection();
  const { ref } = await params;
  // Checks with BRYT Pay again if it's still pending (e.g. a slow transfer).
  const payment = await finalizePayment(ref);
  if (!payment) notFound();

  if (payment.status !== "paid") {
    const failed = payment.status === "failed";
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-[18px] pt-8 pb-12">
        <h1 className="text-[28px] leading-[32px] font-extrabold tracking-[-0.03em]">
          {failed ? "The payment didn't go through" : "Confirming your payment…"}
        </h1>
        <p className="sticker rounded-lg bg-white p-4 font-semibold">
          {failed
            ? "No money was taken. You can try again from the room page."
            : "Your transfer hasn't been confirmed yet. Bank transfers can take a few minutes. Refresh this page in a moment. If money left your account, keep this page and message us."}
        </p>
        {!failed && (
          <>
            <Link href={`/pay/transfer/${payment.reference}`} className="sticker flex h-12 items-center justify-center rounded-md bg-brand-700 font-extrabold text-white">
              Back to transfer details
            </Link>
            <Link href={`/receipt/${payment.reference}`} className="text-center text-sm font-bold text-brand-700 underline">
              Refresh
            </Link>
          </>
        )}
        {payment.listing_id && (
          <Link href={`/rooms/${payment.listing_id}`} className="text-center text-sm font-bold text-brand-700 underline">
            Back to the room
          </Link>
        )}
        <a
          href={whatsappLink(FUT_HOMES_WHATSAPP, `Hi FUT Homes, I tried to pay for Listing #${payment.room_snapshot.code}. Reference: ${payment.reference}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-center text-sm font-bold text-brand-700 underline"
        >
          Message FUT Homes on WhatsApp
        </a>
      </div>
    );
  }

  const no = receiptNumber(payment.receipt_no);
  const next =
    payment.kind === "inspection"
      ? "We'll message you on WhatsApp to set a time for the inspection."
      : "We'll message you on WhatsApp to arrange your keys and move-in.";

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-[18px] pt-6 pb-12">
      <div className="flex flex-col gap-1">
        <span className="w-fit rounded-full border-2 border-ink bg-sticker-mint px-3 py-0.5 text-sm font-extrabold">Payment received</span>
        <h1 className="pt-2 text-[28px] leading-[32px] font-extrabold tracking-[-0.03em]">Thank you, {payment.student_name.split(" ")[0]}!</h1>
        <p className="font-medium text-muted">{next}</p>
      </div>

      <div className="sticker overflow-hidden rounded-lg bg-white">
        <div className="flex items-start justify-between gap-3 bg-brand-700 px-4 py-3.5 text-white">
          <div>
            <p className="text-xl leading-6 font-extrabold">fut homes</p>
            <p className="text-xs font-medium opacity-90">Receipt</p>
          </div>
          <div className="text-right">
            <p className="font-extrabold">{no}</p>
            <p className="text-xs font-medium opacity-90">{paidDate(payment.paid_at)}</p>
          </div>
        </div>

        <div className="grid gap-4 px-4 py-4 text-sm min-[420px]:grid-cols-2">
          <div>
            <p className="text-[11px] font-extrabold tracking-wide text-muted uppercase">Paid by</p>
            <p className="font-extrabold">{payment.student_name}</p>
            <p className="break-all">{payment.student_email}</p>
            <p>{phoneDisplay(payment.student_phone)}</p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold tracking-wide text-muted uppercase">For</p>
            <p className="font-extrabold">{roomLine(payment)}</p>
            <p>Listing #{payment.room_snapshot.code}</p>
            {payment.room_snapshot.agent_name && <p>Agent: {payment.room_snapshot.agent_name}</p>}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 border-t-2 border-ink px-4 py-3.5 text-sm font-semibold">
          <p className="text-[11px] font-extrabold tracking-wide text-muted uppercase">{KIND_LABEL[payment.kind]}</p>
          {payment.items.map((i) => (
            <p key={i.label} className="flex justify-between gap-3">
              <span>{i.label}</span>
              <span className="font-extrabold">{formatNaira(i.amount)}</span>
            </p>
          ))}
          <p className="mt-1 flex justify-between gap-3 border-t-2 border-dashed border-ink pt-2 text-[17px] font-extrabold">
            <span>Total paid</span>
            <span className="text-brand-700">{formatNaira(payment.amount)}</span>
          </p>
        </div>

        <div className="border-t-2 border-ink bg-bg px-4 py-3 text-xs font-medium text-muted">
          <p>
            {channelLabel(payment.channel)} · Paid to FUT Homes
          </p>
          <p className="break-all">Ref: {payment.reference}</p>
        </div>
      </div>

      <a
        href={`/receipt/${payment.reference}/pdf`}
        className="sticker flex h-[52px] items-center justify-center gap-2 rounded-md bg-brand-700 text-[16px] font-extrabold text-white"
      >
        Download receipt (PDF)
      </a>
      <a
        href={whatsappLink(FUT_HOMES_WHATSAPP, `Hi FUT Homes, I just paid for Listing #${payment.room_snapshot.code}. Receipt ${no}.`)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-12 items-center justify-center rounded-md border-2 border-ink bg-white font-extrabold text-ink"
      >
        Message FUT Homes on WhatsApp
      </a>
      <p className="text-center text-xs font-medium text-muted">Keep this link. It&apos;s your receipt. Don&apos;t share it with strangers.</p>
    </div>
  );
}
