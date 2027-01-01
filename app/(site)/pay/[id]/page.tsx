import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { formatNaira } from "@/lib/options";
import { type PaymentKind, isTestMode, payableRoom, paymentsEnabled } from "@/lib/payments";
import PayForm from "./pay-form";

export const instant = false;
export const metadata: Metadata = { title: "Pay", robots: { index: false } };

export default async function PayPage({ params, searchParams }: PageProps<"/pay/[id]">) {
  await connection();
  const { id } = await params;
  const kind: PaymentKind = (await searchParams).for === "inspection" ? "inspection" : "move_in";
  const payable = paymentsEnabled()
    ? await payableRoom(id, kind)
    : { error: "Payments aren't switched on yet. Message FUT Homes on WhatsApp to pay." };

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-[18px] pt-6 pb-12">
      <Link href={`/rooms/${id}`} className="text-sm font-bold text-brand-700 underline-offset-4 hover:underline">
        ← Back to the room
      </Link>
      <h1 className="text-[28px] leading-[32px] font-extrabold tracking-[-0.03em]">
        {kind === "inspection" ? "Pay the inspection fee" : "Pay to secure this room"}
      </h1>

      {"error" in payable ? (
        <p className="sticker rounded-lg bg-white p-4 font-semibold">{payable.error}</p>
      ) : (
        <>
          {isTestMode() && (
            <p className="rounded-md border-2 border-ink bg-sticker-yellow px-3 py-2 text-sm font-bold">
              Test mode: no real money moves. You&apos;ll get a test account and a simulate button.
            </p>
          )}
          <div className="sticker flex flex-col gap-1.5 rounded-lg bg-white p-4 text-sm font-semibold">
            <p className="text-[17px] font-extrabold">
              {payable.snapshot.type_label}
              {payable.snapshot.place ? ` in ${payable.snapshot.place}` : ""}
            </p>
            <p className="pb-1.5 text-muted">Listing #{payable.snapshot.code}</p>
            {payable.items.map((i) => (
              <p key={i.label} className="flex justify-between gap-3">
                <span>{i.label}</span>
                <span className="font-extrabold">{formatNaira(i.amount)}</span>
              </p>
            ))}
            <p className="mt-0.5 flex justify-between gap-3 border-t-2 border-dashed border-ink pt-2 text-[16px] font-extrabold">
              <span>Total</span>
              <span>{formatNaira(payable.total)}</span>
            </p>
          </div>
          <PayForm
            listingId={id}
            kind={kind}
            totalText={formatNaira(payable.total)}
            listingCode={payable.snapshot.code}
            roomLabel={`${payable.snapshot.type_label}${payable.snapshot.place ? ` in ${payable.snapshot.place}` : ""}`}
          />
        </>
      )}
    </div>
  );
}
