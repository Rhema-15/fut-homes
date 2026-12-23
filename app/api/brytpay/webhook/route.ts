import { type NextRequest, NextResponse } from "next/server";
import { finalizePayment, getPaymentByProviderReference } from "@/lib/payments";
import { validBrytWebhook } from "@/lib/bryt-signing";

// BRYT Pay calls this when a transfer settles (or fails/expires), even if
// the student closed the page. Register in BRYT Developer Portal →
// Webhooks: https://fut-homes.name.ng/api/brytpay/webhook
// The endpoint's whsec_ secret goes in Vercel as BRYTPAY_WEBHOOK_SECRET.
// Until that is set this route fails closed (401) and the transfer page's
// polling / "I've paid" check still confirms payments.
export async function POST(request: NextRequest) {
  const body = await request.text();
  const ok = validBrytWebhook(
    body,
    {
      timestamp: request.headers.get("x-bryt-timestamp"),
      eventId: request.headers.get("x-bryt-event-id"),
      signature: request.headers.get("x-bryt-signature"),
    },
    process.env.BRYTPAY_WEBHOOK_SECRET,
  );
  if (!ok) return new NextResponse("Bad signature", { status: 401 });

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return new NextResponse("Bad body", { status: 400 });
  }

  const type = String(request.headers.get("x-bryt-event-type") ?? event.type ?? event.event ?? "");
  if (type === "webhook.test") return NextResponse.json({ ok: true });
  if (!["payment.successful", "payment.failed", "payment.expired"].includes(type)) {
    return NextResponse.json({ ok: true }); // not ours to act on
  }

  // The payload's inner shape isn't fully documented, so look for the
  // references in every plausible place. finalizePayment always confirms
  // with BRYT Pay's verify endpoint before fulfilling anything.
  const data = (event.data ?? {}) as Record<string, unknown>;
  const nested = (data.payment ?? {}) as Record<string, unknown>;
  const pick = (...values: unknown[]) => values.find((v): v is string => typeof v === "string" && v.length > 0);
  const partnerReference = pick(data.partner_reference, nested.partner_reference, event.partner_reference);
  const providerReference = pick(data.reference, nested.reference, event.reference);

  try {
    if (partnerReference) {
      await finalizePayment(partnerReference);
    } else if (providerReference) {
      const payment = await getPaymentByProviderReference(providerReference);
      if (payment) await finalizePayment(payment.reference);
      else console.error("BRYT webhook: no payment for provider reference", providerReference);
    } else {
      console.error("BRYT webhook: no reference in payload", type);
    }
  } catch (e) {
    // Still 200: BRYT Pay retries on failure, and finalize is idempotent,
    // but a poison payload shouldn't retry forever. The transfer page
    // polling and receipt page also finalize.
    console.error("BRYT webhook finalize", e);
  }
  return NextResponse.json({ ok: true });
}
