import "server-only";
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { secretClient } from "@/lib/supabase/admin";
import { ROOM_TYPES, listingCode, rentPeriodText, type RoomType } from "@/lib/options";
import { placeLabel } from "@/lib/locations";
import { brytRequestSignature } from "@/lib/bryt-signing";

// Students pay FUT Homes by bank transfer through BRYT Pay. Flow:
// 1. /pay/<room>?for=move_in|inspection: student enters name, email, phone.
// 2. startPayment saves a "pending" payment, asks BRYT Pay for a single-use
//    virtual account, and sends the student to /pay/transfer/<ref> to
//    transfer the exact amount before the account expires (~30 minutes).
// 3. BRYT Pay calls our webhook when the money lands; the transfer page
//    also polls, and its "I've paid" button checks straight away.
// 4. finalizePayment asks BRYT Pay if the money really arrived, marks the
//    payment paid, gives it a receipt number, and marks the room taken.
// Amounts are always worked out here from the database, never from the form.
// FUT Homes absorbs BRYT Pay's 1.5% fee (the portal's merchant default),
// so the student transfers exactly the rent/fees total.

export type PaymentKind = "inspection" | "move_in";
export type Item = { label: string; amount: number };

// The single-use account the student transfers to. Stored in the payments
// columns added by SQL 016; until Rhema runs it, it lives in
// room_snapshot.transfer instead (see storeTransfer).
export type TransferInstructions = {
  provider_reference: string | null; // BRYT Pay's reference
  bank_name: string;
  account_number: string;
  account_name: string;
  amount_to_pay: number; // naira
  expires_at: string | null;
  fee_amount: number | null;
  net_amount: number | null;
};

export type RoomSnapshot = {
  code: string;
  title: string;
  room_type: RoomType;
  type_label: string;
  place: string | null;
  rent_period: string;
  agent_name: string | null;
  // The student's answer in the before-payment availability popup.
  // Internal only: it decides whether an unavailable-room refund is full
  // (FUT Homes had confirmed it) or minus ₦3,000 (paid unconfirmed).
  availability_confirmation?: "confirmed_by_fut_homes" | "not_confirmed";
  transfer?: TransferInstructions;
};

export type Payment = {
  id: string;
  reference: string;
  listing_id: string | null;
  kind: PaymentKind;
  amount: number;
  items: Item[];
  room_snapshot: RoomSnapshot;
  student_name: string;
  student_email: string;
  student_phone: string;
  status: "pending" | "paid" | "failed";
  receipt_no: number | null;
  channel: string | null;
  paid_at: string | null;
  emailed_at: string | null;
  agent_paid_at: string | null;
  admin_note?: string | null;
  created_at: string;
  // SQL 016 columns (absent until it is run).
  provider?: string | null;
  provider_reference?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  account_name?: string | null;
  amount_to_pay?: number | null;
  expires_at?: string | null;
  fee_amount?: number | null;
  net_amount?: number | null;
  amount_received?: number | null;
};

export function paymentsEnabled(): boolean {
  return !!process.env.BRYTPAY_API_KEY && !!process.env.SUPABASE_SECRET_KEY;
}

export function isTestMode(): boolean {
  return (process.env.BRYTPAY_API_KEY ?? "").startsWith("bryt_test_");
}

export function receiptNumber(n: number | null): string {
  return n === null ? "—" : `FH-${String(n).padStart(6, "0")}`;
}

export const KIND_LABEL: Record<PaymentKind, string> = {
  inspection: "Inspection fee",
  move_in: "Rent and move-in fees",
};

// Where the student was told to transfer, whichever storage is in use.
export function paymentTransfer(p: Payment): TransferInstructions | null {
  if (p.account_number && p.bank_name && p.account_name) {
    return {
      provider_reference: p.provider_reference ?? null,
      bank_name: p.bank_name,
      account_number: p.account_number,
      account_name: p.account_name,
      amount_to_pay: p.amount_to_pay ?? p.amount,
      expires_at: p.expires_at ?? null,
      fee_amount: p.fee_amount ?? null,
      net_amount: p.net_amount ?? null,
    };
  }
  return p.room_snapshot?.transfer ?? null;
}

type RoomRow = {
  id: string;
  agent_id: string | null;
  title: string;
  room_type: RoomType | null;
  area: string | null;
  location: string | null;
  price: number | null;
  agent_fee: number | null;
  caution_fee: number | null;
  inspection_fee: number | null;
  rent_months: number | null;
  status: "available" | "taken";
  is_published: boolean;
  agents: { name: string; is_active: boolean } | null;
};

export type PayableRoom = { room: RoomRow; items: Item[]; total: number; snapshot: RoomSnapshot };

const HOLD_MESSAGE = "Someone is securing this room right now. Check back in about 30 minutes — if they don't pay, it opens up again.";
// A pending payment with no stored expiry still holds the room this long.
const HOLD_MINUTES = 35;

// When a pending payment stops holding its room.
function holdExpiresAt(p: Payment): number {
  const transfer = paymentTransfer(p);
  if (transfer?.expires_at) {
    const t = Date.parse(transfer.expires_at);
    if (Number.isFinite(t)) return t;
  }
  return Date.parse(p.created_at) + HOLD_MINUTES * 60_000;
}

// Pending move-in payments holding this room right now. With
// includeStarting, a payment created in the last few minutes counts even
// before its transfer instructions are stored (it is mid-checkout).
async function roomHolds(listingId: string, includeStarting = false): Promise<Payment[]> {
  const { data, error } = await secretClient()
    .from("payments")
    .select("*")
    .eq("listing_id", listingId)
    .eq("kind", "move_in")
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error) {
    console.error("roomHolds", error);
    throw new Error("holds check failed");
  }
  const now = Date.now();
  return ((data ?? []) as Payment[]).filter((p) => {
    if (holdExpiresAt(p) <= now) return false;
    if (paymentTransfer(p)) return true;
    return includeStarting && now - Date.parse(p.created_at) < 3 * 60_000;
  });
}

// What a student would pay for this room, or a reason they can't.
export async function payableRoom(listingId: string, kind: PaymentKind): Promise<PayableRoom | { error: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return { error: "This room wasn't found." };
  const { data, error } = await secretClient()
    .from("listings")
    .select(
      "id, agent_id, title, room_type, area, location, price, agent_fee, caution_fee, inspection_fee, rent_months, status, is_published, agents(name, is_active)",
    )
    .eq("id", listingId)
    .maybeSingle();
  if (error) {
    console.error("payableRoom", error);
    return { error: "Payments aren't set up yet. Message FUT Homes on WhatsApp to pay." };
  }
  const room = data as unknown as RoomRow | null;
  if (!room || !room.is_published || !room.agents?.is_active || !room.room_type) return { error: "This room isn't on FUT Homes any more." };
  if (room.status === "taken") return { error: "Sorry, this room has just been taken." };

  // Double-payment protection: an unexpired pending move-in holds the
  // room. Shared rooms hold one space each against spaces_left (paid
  // move-ins have already counted it down). Inspections never hold.
  if (kind === "move_in") {
    let holds: Payment[];
    try {
      holds = await roomHolds(room.id);
    } catch {
      return { error: "Payments aren't working right now. Try again in a minute, or message FUT Homes on WhatsApp." };
    }
    if (room.room_type === "shared") {
      const { data: s } = await secretClient().from("listings").select("spaces_left").eq("id", room.id).maybeSingle();
      const spaces = (s as { spaces_left: number | null } | null)?.spaces_left ?? null;
      if (spaces === 0) return { error: "Sorry, all the roommate spaces in this room are taken." };
      if (spaces !== null && holds.length >= spaces) return { error: HOLD_MESSAGE };
    } else if (holds.length > 0) {
      return { error: HOLD_MESSAGE };
    }
  }

  const items: Item[] = [];
  if (kind === "inspection") {
    if (!room.inspection_fee) return { error: "This room has no inspection fee to pay." };
    items.push({ label: "Inspection fee", amount: room.inspection_fee });
  } else {
    if (!room.price) return { error: "This room has no price yet. Message FUT Homes on WhatsApp." };
    const rentLabel = room.room_type === "shared" ? "Your share of rent" : "Rent";
    items.push({ label: `${rentLabel} (${rentPeriodText(room.rent_months)})`, amount: room.price });
    if (room.agent_fee) items.push({ label: "Agent fee", amount: room.agent_fee });
    if (room.caution_fee) items.push({ label: "Caution fee", amount: room.caution_fee });
  }
  const total = items.reduce((s, i) => s + i.amount, 0);
  // BRYT Pay transfer limits.
  if (total < 100 || total > 5_000_000) {
    return { error: "This amount can't be paid by bank transfer here. Message FUT Homes on WhatsApp to pay." };
  }
  return {
    room,
    items,
    total,
    snapshot: {
      code: listingCode(room.id),
      title: room.title,
      room_type: room.room_type,
      type_label: ROOM_TYPES[room.room_type],
      place: placeLabel(room),
      rent_period: rentPeriodText(room.rent_months),
      agent_name: room.agents?.name ?? null,
    },
  };
}

// After inserting our pending payment, make sure nobody ahead of us holds
// the room (two students submitting at the same moment). Earliest wins.
export async function heldBySomeoneElse(payment: Payment): Promise<boolean> {
  if (payment.kind !== "move_in" || !payment.listing_id) return false;
  let holds: Payment[];
  try {
    holds = await roomHolds(payment.listing_id, true);
  } catch {
    return false; // payableRoom already checked; don't block on a blip
  }
  const others = holds.filter((p) => p.id !== payment.id);
  if (payment.room_snapshot.room_type !== "shared") return others.length > 0;
  const { data: s } = await secretClient().from("listings").select("spaces_left").eq("id", payment.listing_id).maybeSingle();
  const spaces = (s as { spaces_left: number | null } | null)?.spaces_left ?? null;
  return spaces !== null && others.length >= spaces;
}

export function newReference(): string {
  return `FH${Date.now().toString(36).toUpperCase()}${randomBytes(10).toString("hex").toUpperCase()}`;
}

// --- BRYT Pay API -------------------------------------------------------

const BRYT_BASE = "https://brytpay.name.ng/api/v1";

type BrytEnvelope<T> = { success: boolean; message?: string; data?: T; error?: { code?: string } };

type BrytPayment = {
  reference?: string;
  partner_reference?: string;
  status?: string;
  currency?: string;
  requested_amount?: number;
  expected_amount?: number;
  fee_amount?: number;
  net_amount?: number;
  amount_received?: number;
  paid_at?: string | null;
  payment_instructions?: {
    bank_name?: string;
    account_number?: string;
    account_name?: string;
    amount_to_pay?: number;
    expires_at?: string;
  };
};

async function bryt<T>(
  method: "GET" | "POST",
  normalizedPath: string,
  body?: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): Promise<BrytEnvelope<T> | null> {
  const rawBody = body ? JSON.stringify(body) : "";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${process.env.BRYTPAY_API_KEY}`,
    ...extraHeaders,
  };
  if (body) headers["Content-Type"] = "application/json";
  // Inbound HMAC signing, when the key was created with a signing secret.
  const signingSecret = process.env.BRYTPAY_SIGNING_SECRET;
  if (signingSecret) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString("hex");
    headers["X-BRYT-Timestamp"] = timestamp;
    headers["X-BRYT-Nonce"] = nonce;
    headers["X-BRYT-Signature"] = brytRequestSignature(signingSecret, timestamp, nonce, method, normalizedPath, rawBody);
  }
  try {
    const res = await fetch(`${BRYT_BASE}${normalizedPath}`, {
      method,
      headers,
      body: body ? rawBody : undefined,
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as BrytEnvelope<T> | null;
    if (!json) {
      console.error(`BRYT Pay ${method} ${normalizedPath}: HTTP ${res.status}, no JSON body`);
      return null;
    }
    if (!json.success) {
      console.error(`BRYT Pay ${method} ${normalizedPath}:`, res.status, json.error?.code ?? "", json.message ?? "");
    }
    return json;
  } catch (e) {
    console.error(`BRYT Pay ${method} ${normalizedPath} failed`, e);
    return null;
  }
}

const naira = (v: number | undefined | null): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null;

// Asks BRYT Pay for a single-use transfer account. Our reference is both
// the partner_reference and the idempotency key, so a retry is safe.
// No fee_bearer is sent: the portal default (merchant) applies.
export async function initializeBrytPayment(p: {
  reference: string;
  amount: number;
  email: string;
  name: string;
  phone: string;
  metadata: Record<string, unknown>;
}): Promise<TransferInstructions | null> {
  const result = await bryt<BrytPayment>(
    "POST",
    "/payments/initialize",
    {
      amount: p.amount,
      currency: "NGN",
      customer_email: p.email,
      customer_name: p.name,
      customer_phone: p.phone,
      partner_reference: p.reference,
      metadata: p.metadata,
    },
    { "Idempotency-Key": p.reference },
  );
  const data = result?.success ? result.data : undefined;
  const instructions = data?.payment_instructions;
  if (!data || !instructions?.bank_name || !instructions.account_number || !instructions.account_name) {
    if (result?.success) console.error("BRYT Pay initialize: missing payment_instructions", data?.reference);
    return null;
  }
  return {
    provider_reference: data.reference ?? null,
    bank_name: instructions.bank_name,
    account_number: instructions.account_number,
    account_name: instructions.account_name,
    amount_to_pay: naira(instructions.amount_to_pay) ?? naira(data.expected_amount) ?? p.amount,
    expires_at: instructions.expires_at ?? null,
    fee_amount: naira(data.fee_amount),
    net_amount: naira(data.net_amount),
  };
}

async function verifyBrytPayment(reference: string): Promise<BrytPayment | null> {
  const result = await bryt<BrytPayment>("GET", `/payments/verify/${encodeURIComponent(reference)}`);
  return result?.success && result.data ? result.data : null;
}

// Test keys only: pretend the transfer arrived (sandbox simulation).
export async function simulateBrytPayment(reference: string): Promise<boolean> {
  if (!isTestMode()) return false;
  const result = await bryt("POST", `/sandbox/payments/${encodeURIComponent(reference)}/simulate`, { outcome: "paid" });
  return !!result?.success;
}

// --- Storing payments (with pre-016 fallback) ---------------------------

// Columns added by SQL 016. Until it is run, writes that mention them fail
// with 42703/PGRST204 and we retry without them, keeping the transfer
// instructions inside room_snapshot.transfer.
const NEW_COLUMNS = [
  "provider",
  "provider_reference",
  "bank_name",
  "account_number",
  "account_name",
  "amount_to_pay",
  "expires_at",
  "fee_amount",
  "net_amount",
  "amount_received",
];

function missingColumn(error: { code?: string } | null): boolean {
  return !!error && (error.code === "42703" || error.code === "PGRST204");
}

function withoutNewColumns(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([key]) => !NEW_COLUMNS.includes(key)));
}

// Updates one payment, retrying without the SQL 016 columns if needed.
// Returns the updated row, or null if no row matched / the update failed.
async function updatePayment(
  id: string,
  fields: Record<string, unknown>,
  onlyIfStatus?: Payment["status"],
): Promise<Payment | null> {
  const run = (f: Record<string, unknown>) => {
    let query = secretClient().from("payments").update(f).eq("id", id);
    if (onlyIfStatus) query = query.eq("status", onlyIfStatus);
    return query.select("*").maybeSingle();
  };
  let { data, error } = await run(fields);
  if (missingColumn(error)) ({ data, error } = await run(withoutNewColumns(fields)));
  if (error) {
    console.error("updatePayment", id, error);
    return null;
  }
  return (data as Payment | null) ?? null;
}

// Saves the transfer instructions on a pending payment. Tries the SQL 016
// columns and the snapshot copy together; before 016 the columns are
// dropped and the snapshot copy carries it.
export async function storeTransfer(payment: Payment, transfer: TransferInstructions): Promise<boolean> {
  const updated = await updatePayment(payment.id, {
    provider: "brytpay",
    provider_reference: transfer.provider_reference,
    bank_name: transfer.bank_name,
    account_number: transfer.account_number,
    account_name: transfer.account_name,
    amount_to_pay: transfer.amount_to_pay,
    expires_at: transfer.expires_at,
    fee_amount: transfer.fee_amount,
    net_amount: transfer.net_amount,
    room_snapshot: { ...payment.room_snapshot, transfer },
  });
  return !!updated;
}

export async function markPaymentFailed(payment: Payment, note: string): Promise<void> {
  await updatePayment(payment.id, { status: "failed", admin_note: note }, "pending");
}

export async function getPayment(reference: string): Promise<Payment | null> {
  if (!/^FH[A-Z0-9]{20,40}$/.test(reference)) return null;
  const { data } = await secretClient().from("payments").select("*").eq("reference", reference).maybeSingle();
  return (data as Payment | null) ?? null;
}

// Webhooks usually carry our partner_reference, but if only BRYT Pay's
// reference arrives, find the payment by it (column or snapshot copy).
export async function getPaymentByProviderReference(providerReference: string): Promise<Payment | null> {
  const byColumn = await secretClient()
    .from("payments")
    .select("*")
    .eq("provider_reference", providerReference)
    .maybeSingle();
  if (byColumn.data) return byColumn.data as Payment;
  const bySnapshot = await secretClient()
    .from("payments")
    .select("*")
    .eq("room_snapshot->transfer->>provider_reference", providerReference)
    .maybeSingle();
  return (bySnapshot.data as Payment | null) ?? null;
}

// Gives a paid payment its receipt number, exactly once. SQL 016's
// assign_receipt_no does it atomically (no gaps from races); before 016
// we allocate then claim with a conditional update.
async function allocateReceipt(payment: Payment): Promise<Payment> {
  if (payment.receipt_no !== null) return payment;
  const db = secretClient();
  const { data: assigned, error: rpcError } = await db.rpc("assign_receipt_no", { p_payment_id: payment.id });
  if (!rpcError && typeof assigned === "number") return { ...payment, receipt_no: assigned };
  if (rpcError && rpcError.code !== "PGRST202" && rpcError.code !== "42883") {
    console.error(`Payment ${payment.reference}: assign_receipt_no`, rpcError);
  }
  const { data: no, error: noError } = await db.rpc("next_receipt_no");
  if (noError || typeof no !== "number") {
    console.error(`Payment ${payment.reference}: receipt number`, noError);
    return payment;
  }
  const { data: updated, error: updateError } = await db
    .from("payments")
    .update({ receipt_no: no })
    .eq("id", payment.id)
    .eq("status", "paid")
    .is("receipt_no", null)
    .select("*")
    .maybeSingle();
  if (updateError) console.error(`Payment ${payment.reference}: saving receipt number`, updateError);
  if (updated) return updated as Payment;
  // Someone else allocated first; use theirs.
  return (await getPayment(payment.reference)) ?? payment;
}

// Checks with BRYT Pay and records the result. Safe to call many times
// (webhook, transfer-page polling, receipt page): only the first call
// marks it paid, and a paid payment missing its receipt number gets one.
export async function finalizePayment(reference: string): Promise<Payment | null> {
  const payment = await getPayment(reference);
  if (!payment) return null;
  if (payment.status === "paid") return allocateReceipt(payment);
  if (payment.status !== "pending" || !paymentsEnabled()) return payment;

  const verified = await verifyBrytPayment(reference);
  if (!verified?.status) return payment;

  if (verified.status === "failed" || verified.status === "expired") {
    const failed = await updatePayment(payment.id, { status: "failed" }, "pending");
    return failed ?? { ...payment, status: "failed" };
  }
  if (verified.status === "underpaid") {
    // BRYT Pay holds underpayments for manual reconciliation; a later
    // payment.successful may still arrive. Keep pending, flag for Rhema.
    const note = `UNDERPAYMENT received ${naira(verified.amount_received) ?? "?"} of ${naira(verified.expected_amount) ?? payment.amount} — BRYT Pay reconciliation needed`;
    console.error(`Payment ${reference}: ${note}`);
    if (payment.admin_note !== note) await updatePayment(payment.id, { admin_note: note }, "pending");
    return { ...payment, admin_note: note };
  }
  if (verified.status !== "paid") return payment; // still pending

  const expected = verified.expected_amount ?? paymentTransfer(payment)?.amount_to_pay ?? payment.amount;
  const received = verified.amount_received ?? expected;
  if ((verified.currency && verified.currency !== "NGN") || received + 0.5 < expected) {
    console.error(
      `Payment ${reference}: BRYT Pay says paid but received ${received} ${verified.currency ?? "?"} vs expected ${expected} NGN`,
    );
    return payment;
  }

  // Did someone else already take this room with a paid move-in?
  let refundNote: string | null = null;
  if (payment.kind === "move_in" && payment.listing_id) {
    const db = secretClient();
    const { data: listing } = await db.from("listings").select("status, spaces_left").eq("id", payment.listing_id).maybeSingle();
    const row = listing as { status: string; spaces_left: number | null } | null;
    if (payment.room_snapshot.room_type === "shared") {
      if (row?.spaces_left === 0) refundNote = "PAID BUT ROOM ALREADY TAKEN — refund needed";
    } else if (row?.status === "taken") {
      refundNote = "PAID BUT ROOM ALREADY TAKEN — refund needed";
    }
    if (refundNote) console.error(`Payment ${reference}: ${refundNote}`);
  }

  const updated = await updatePayment(
    payment.id,
    {
      status: "paid",
      channel: "bank_transfer",
      paid_at: verified.paid_at ?? new Date().toISOString(),
      provider: "brytpay",
      provider_reference: verified.reference ?? paymentTransfer(payment)?.provider_reference ?? null,
      amount_received: naira(verified.amount_received),
      fee_amount: naira(verified.fee_amount),
      net_amount: naira(verified.net_amount),
      ...(refundNote ? { admin_note: refundNote } : {}),
    },
    "pending",
  );
  if (!updated) {
    // Someone else finished it first (or the update failed).
    const current = await getPayment(reference);
    return current?.status === "paid" ? allocateReceipt(current) : current;
  }

  const paid = await allocateReceipt(updated);
  // Email the receipt after the response, so the student isn't kept waiting.
  after(async () => {
    const { sendReceiptEmail, sendAdminPaymentAlert } = await import("@/lib/email");
    // IT room paid (move-in, room really taken): owner gets the paid
    // email once, and Rhema's alert carries a one-tap WhatsApp to them.
    let itOwner = null;
    if (paid.kind === "move_in" && paid.listing_id && !refundNote) {
      const { itApplicationForListing, notifyItOwner } = await import("@/lib/it-notify");
      itOwner = await itApplicationForListing(paid.listing_id);
      if (itOwner) await notifyItOwner(itOwner, "paid");
    }
    const { upsertContact } = await import("@/lib/contacts");
    const [sent] = await Promise.all([
      sendReceiptEmail(paid),
      sendAdminPaymentAlert(paid, itOwner),
      upsertContact({
        name: paid.student_name,
        email: paid.student_email,
        whatsapp: paid.student_phone,
        tag: "payer",
        source: `payment:${paid.kind}`,
      }),
    ]);
    if (sent) {
      await secretClient().from("payments").update({ emailed_at: new Date().toISOString() }).eq("id", paid.id);
    }
  });

  // A paid move-in takes the room off the market. Shared rooms count down
  // "roommates needed" and come down at 0 (if Rhema didn't set a number,
  // they stay up). Skipped when the room was already gone (refund case).
  if (paid.kind === "move_in" && paid.listing_id && !refundNote) {
    const db = secretClient();
    const now = new Date().toISOString();
    const takeDown = async () => {
      const { data, error } = await db
        .from("listings")
        .update({ status: "taken", taken_at: now })
        .eq("id", paid.listing_id!)
        .eq("status", "available")
        .select("id")
        .maybeSingle();
      if (error || !data) console.error(`Payment ${reference}: marking room taken`, error ?? "no row updated");
    };
    if (paid.room_snapshot.room_type !== "shared") {
      await takeDown();
    } else {
      // Count down, retrying once if a concurrent payment moved it first.
      for (let attempt = 0; attempt < 2; attempt++) {
        const { data: s, error: readError } = await db.from("listings").select("spaces_left").eq("id", paid.listing_id).maybeSingle();
        if (readError) {
          console.error(`Payment ${reference}: reading spaces_left`, readError);
          break;
        }
        const left = (s as { spaces_left: number | null } | null)?.spaces_left ?? null;
        if (left === null) break; // not counted
        if (left === 0) break; // already full; refund note handled above
        const next = left - 1;
        const { data: changed, error: updateError } = await db
          .from("listings")
          .update({ spaces_left: next })
          .eq("id", paid.listing_id)
          .eq("spaces_left", left)
          .select("id")
          .maybeSingle();
        if (updateError) {
          console.error(`Payment ${reference}: counting down spaces_left`, updateError);
          break;
        }
        if (changed) {
          if (next === 0) await takeDown();
          break;
        }
        if (attempt === 1) console.error(`Payment ${reference}: spaces_left countdown lost a race twice`);
      }
    }
  }
  return paid;
}
