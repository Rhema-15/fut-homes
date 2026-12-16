import { type NextRequest, NextResponse } from "next/server";
import { finalizePayment } from "@/lib/payments";

// Paystack sends the student back here after paying: /pay/done?reference=...
// We check the payment with Paystack, then show the receipt.
export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference") ?? request.nextUrl.searchParams.get("trxref") ?? "";
  const payment = await finalizePayment(reference).catch((e) => {
    console.error("pay/done", e);
    return null;
  });
  if (!payment) return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.redirect(new URL(`/receipt/${payment.reference}`, request.url));
}
