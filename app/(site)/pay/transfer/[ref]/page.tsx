import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { formatNaira } from "@/lib/options";
import { KIND_LABEL, finalizePayment, isTestMode, paymentTransfer } from "@/lib/payments";
import { FUT_HOMES_WHATSAPP, whatsappLink } from "@/lib/contact";
import TransferClient from "./transfer-client";

export const instant = false;
export const metadata: Metadata = { title: "Transfer to pay", robots: { index: false } };

// The student transfers the exact amount to this single-use account.
// finalizePayment runs on load too, in case the money already landed.
export default async function TransferPage({ params }: PageProps<"/pay/transfer/[ref]">) {
  await connection();
  const { ref } = await params;
  const payment = await finalizePayment(ref);
  if (!payment) notFound();
  if (payment.status === "paid") redirect(`/receipt/${payment.reference}`);

  const transfer = paymentTransfer(payment);
  const failed = payment.status === "failed";

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-[18px] pt-6 pb-12">
      {payment.listing_id && (
        <Link href={`/rooms/${payment.listing_id}`} className="text-sm font-bold text-brand-700 underline-offset-4 hover:underline">
          ← Back to the room
        </Link>
      )}
      <h1 className="text-[28px] leading-[32px] font-extrabold tracking-[-0.03em]">
        {failed ? "This payment didn't go through" : "Transfer to pay"}
      </h1>

      {isTestMode() && !failed && (
        <p className="rounded-md border-2 border-ink bg-sticker-yellow px-3 py-2 text-sm font-bold">
          Test mode: no real money moves. Use the simulate button below instead of transferring.
        </p>
      )}

      {failed || !transfer ? (
        <>
          <p className="sticker rounded-lg bg-white p-4 font-semibold">
            {failed
              ? "No money was taken by FUT Homes. You can try again from the room page. If you did transfer, message us on WhatsApp with your proof."
              : "We couldn't set up your transfer account. Message FUT Homes on WhatsApp and we'll sort it out."}
          </p>
          <a
            href={whatsappLink(FUT_HOMES_WHATSAPP, `Hi FUT Homes, I tried to pay for Listing #${payment.room_snapshot.code}. Reference: ${payment.reference}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-center text-sm font-bold text-brand-700 underline"
          >
            Message FUT Homes on WhatsApp
          </a>
        </>
      ) : (
        <>
          <p className="font-medium text-muted">
            {KIND_LABEL[payment.kind]} for {payment.room_snapshot.type_label}
            {payment.room_snapshot.place ? ` in ${payment.room_snapshot.place}` : ""} · Listing #{payment.room_snapshot.code}.
            Transfer the exact amount below from any bank app — this account is only for this payment.
          </p>
          <div className="sticker flex flex-col gap-2.5 rounded-lg bg-white p-4 text-sm font-semibold">
            <p className="flex justify-between gap-3">
              <span className="text-muted">Bank</span>
              <span className="text-right font-extrabold">{transfer.bank_name}</span>
            </p>
            <p className="flex justify-between gap-3">
              <span className="text-muted">Account number</span>
              <span className="text-right text-[17px] font-extrabold tracking-wide">{transfer.account_number}</span>
            </p>
            <p className="flex justify-between gap-3">
              <span className="text-muted">Account name</span>
              <span className="text-right font-extrabold">{transfer.account_name}</span>
            </p>
            <p className="mt-0.5 flex justify-between gap-3 border-t-2 border-dashed border-ink pt-2.5 text-[16px] font-extrabold">
              <span>Amount to transfer</span>
              <span className="text-brand-700">{formatNaira(transfer.amount_to_pay)}</span>
            </p>
          </div>
          <TransferClient
            reference={payment.reference}
            accountNumber={transfer.account_number}
            expiresAt={transfer.expires_at}
            testMode={isTestMode()}
          />
        </>
      )}
    </div>
  );
}
