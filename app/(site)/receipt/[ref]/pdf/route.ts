import { type NextRequest, NextResponse } from "next/server";
import { finalizePayment, receiptNumber } from "@/lib/payments";
import { receiptPdf } from "@/lib/receipt";

// Download the receipt as a PDF. The long random reference in the link is
// what keeps it private.
export async function GET(_request: NextRequest, ctx: RouteContext<"/receipt/[ref]/pdf">) {
  const { ref } = await ctx.params;
  const payment = await finalizePayment(ref);
  if (!payment || payment.status !== "paid") return new NextResponse("Receipt not ready", { status: 404 });
  const pdf = await receiptPdf(payment);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="FUT-Homes-receipt-${receiptNumber(payment.receipt_no)}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
