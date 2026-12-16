import { type NextRequest, NextResponse } from "next/server";
import { finalizePayment, validPaystackSignature } from "@/lib/payments";

// Paystack calls this when a payment succeeds, even if the student closed
// the page before coming back. Set it in Paystack → Settings → API Keys &
// Webhooks: https://fut-homes.name.ng/api/paystack/webhook
export async function POST(request: NextRequest) {
  const body = await request.text();
  if (!validPaystackSignature(body, request.headers.get("x-paystack-signature"))) {
    return new NextResponse("Bad signature", { status: 401 });
  }
  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(body);
  } catch {
    return new NextResponse("Bad body", { status: 400 });
  }
  // "charge.success" (shown as Transactions → success in the dashboard).
  // finalizePayment checks with Paystack itself, so any success event is safe.
  if (/success/.test(event.event ?? "") && event.data?.reference) {
    await finalizePayment(event.data.reference).catch((e) => console.error("webhook", e));
  }
  return NextResponse.json({ ok: true });
}
