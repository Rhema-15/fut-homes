"use server";

import { finalizePayment, getPayment, isTestMode, paymentTransfer, simulateBrytPayment } from "@/lib/payments";

export type CheckResult = { status: "pending" | "paid" | "failed" | "missing"; reference: string };

// "I've paid" button and the transfer page's polling both land here.
export async function checkPayment(reference: string): Promise<CheckResult> {
  const payment = await finalizePayment(reference).catch((e) => {
    console.error("checkPayment", e);
    return null;
  });
  if (!payment) return { status: "missing", reference };
  return { status: payment.status, reference: payment.reference };
}

// Test mode only: pretend the transfer arrived, via BRYT Pay's sandbox.
// Guarded here as well as in simulateBrytPayment, so a live key can
// never trigger it.
export async function simulatePayment(reference: string): Promise<CheckResult> {
  if (!isTestMode()) return { status: "pending", reference };
  const payment = await getPayment(reference);
  if (!payment) return { status: "missing", reference };
  if (payment.status === "pending") {
    const providerReference = paymentTransfer(payment)?.provider_reference;
    await simulateBrytPayment(providerReference ?? reference);
  }
  return checkPayment(reference);
}
