import "server-only";
import { type Payment, KIND_LABEL, receiptNumber } from "@/lib/payments";
import { SITE, channelLabel, paidDate, roomLine, receiptPdf } from "@/lib/receipt";
import { FUT_HOMES_WHATSAPP } from "@/lib/contact";
import { formatNaira, listingCode } from "@/lib/options";
import { formatItDate, itWhatsappMessage, type ItApplication } from "@/lib/it-rooms";
import { whatsappLink } from "@/lib/contact";

// Receipt emails go out through Resend (resend.com) from the FUT Homes
// domain. Env: RESEND_API_KEY, and optionally RECEIPTS_FROM.
export function emailEnabled(): boolean {
  return !!process.env.RESEND_API_KEY;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function receiptHtml(p: Payment): string {
  const no = receiptNumber(p.receipt_no);
  const url = `https://${SITE}/receipt/${p.reference}`;
  const rows = p.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;color:#160b33">${esc(i.label)}</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#160b33">${formatNaira(i.amount)}</td></tr>`,
    )
    .join("");
  const next =
    p.kind === "inspection"
      ? "We'll message you on WhatsApp to set a time for the inspection."
      : "We'll message you on WhatsApp to arrange your keys and move-in.";
  return `<!doctype html><html><body style="margin:0;background:#f3eeff;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3eeff;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:2px solid #160b33;border-radius:18px;overflow:hidden">
<tr><td style="background:#5b2be0;padding:18px 20px;color:#ffffff">
<div style="font-size:22px;font-weight:800">fut homes</div>
<div style="font-size:13px;opacity:.9">Receipt ${no} · ${esc(paidDate(p.paid_at))}</div>
</td></tr>
<tr><td style="padding:20px">
<p style="margin:0 0 6px;font-size:18px;font-weight:800;color:#160b33">Thank you, ${esc(p.student_name.split(" ")[0])}! Payment received.</p>
<p style="margin:0 0 16px;font-size:14px;color:#4b3f6b">${next}</p>
<p style="margin:0;font-size:12px;font-weight:700;color:#4b3f6b;text-transform:uppercase">For</p>
<p style="margin:2px 0 16px;font-size:15px;font-weight:700;color:#160b33">${esc(roomLine(p))} · Listing #${p.room_snapshot.code}</p>
<p style="margin:0;font-size:12px;font-weight:700;color:#4b3f6b;text-transform:uppercase">${KIND_LABEL[p.kind]}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows}
<tr><td style="padding:10px 0 0;border-top:2px dashed #160b33;font-size:16px;font-weight:800;color:#160b33">Total paid</td>
<td style="padding:10px 0 0;border-top:2px dashed #160b33;text-align:right;font-size:18px;font-weight:800;color:#5b2be0">${formatNaira(p.amount)}</td></tr>
</table>
<p style="margin:16px 0 0;font-size:12px;color:#4b3f6b">${esc(channelLabel(p.channel))} · Paid to FUT Homes · Ref ${esc(p.reference)}</p>
<p style="margin:20px 0 0"><a href="${url}" style="display:inline-block;background:#5b2be0;color:#ffffff;text-decoration:none;font-weight:800;padding:12px 18px;border-radius:12px;border:2px solid #160b33">View your receipt</a></p>
<p style="margin:16px 0 0;font-size:12px;color:#4b3f6b">The PDF receipt is attached. Questions? WhatsApp <a href="https://wa.me/${FUT_HOMES_WHATSAPP}" style="color:#5b2be0">+${FUT_HOMES_WHATSAPP}</a> and quote ${no}.</p>
</td></tr></table>
<p style="font-size:11px;color:#4b3f6b;margin:12px 0 0">FUT Homes · ${SITE}</p>
</td></tr></table></body></html>`;
}

// Returns true when Resend accepted the email.
export async function sendReceiptEmail(p: Payment): Promise<boolean> {
  if (!emailEnabled() || p.status !== "paid") return false;
  try {
    const pdf = await receiptPdf(p);
    const no = receiptNumber(p.receipt_no);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RECEIPTS_FROM || `FUT Homes <receipts@${SITE}>`,
        to: [p.student_email],
        subject: `Your FUT Homes receipt ${no} (${formatNaira(p.amount)})`,
        html: receiptHtml(p),
        attachments: [{ filename: `FUT-Homes-receipt-${no}.pdf`, content: Buffer.from(pdf).toString("base64") }],
      }),
    });
    if (!res.ok) console.error("Resend:", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("Receipt email failed", e);
    return false;
  }
}

// Tells FUT Homes about a new payment, so Rhema can contact the student and
// arrange the agent. Env: ADMIN_EMAIL (default futmxhomes@gmail.com).
export async function sendAdminPaymentAlert(p: Payment, itOwner?: ItApplication | null): Promise<boolean> {
  if (!emailEnabled() || p.status !== "paid") return false;
  const to = process.env.ADMIN_EMAIL || "futmxhomes@gmail.com";
  const no = receiptNumber(p.receipt_no);
  const phone = p.student_phone.startsWith("234") ? p.student_phone : "234" + p.student_phone.replace(/^0/, "");
  const row = (k: string, v: string) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#4b3f6b;vertical-align:top">${k}</td><td style="padding:4px 0;color:#160b33;font-weight:700">${v}</td></tr>`;
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;background:#f3eeff;padding:20px">
<div style="max-width:520px;margin:auto;background:#fff;border:2px solid #160b33;border-radius:16px;padding:20px">
<p style="margin:0 0 4px;font-size:20px;font-weight:800;color:#160b33">💰 ${formatNaira(p.amount)} received</p>
<p style="margin:0 0 14px;color:#4b3f6b">${KIND_LABEL[p.kind]} · ${no}</p>
${p.admin_note ? `<p style="margin:0 0 14px;background:#fde8e8;border:2px solid #b91c1c;border-radius:10px;padding:10px 12px;color:#7f1d1d;font-weight:800">⚠️ ${esc(p.admin_note)}</p>` : ""}
<table role="presentation" style="font-size:14px">
${row("Student", esc(p.student_name))}
${row("WhatsApp", `<a href="https://wa.me/${phone}" style="color:#5b2be0">+${phone}</a>`)}
${row("Email", esc(p.student_email))}
${row("Room", `${esc(roomLine(p))} · #${p.room_snapshot.code}`)}
${row("Agent", esc(p.room_snapshot.agent_name ?? "—"))}
${row("Paid", esc(paidDate(p.paid_at)))}
${itOwner ? row("IT owner", `${esc(itOwner.full_name)} · receives ${formatNaira(itOwner.price_6_months)}`) : ""}
</table>
<p style="margin:18px 0 0"><a href="https://wa.me/${phone}" style="display:inline-block;background:#1f8a4c;color:#fff;text-decoration:none;font-weight:800;padding:10px 16px;border-radius:10px">Message student</a>
${itOwner ? `&nbsp;<a href="${whatsappLink(itOwner.whatsapp, itWhatsappMessage(itOwner, "paid"))}" style="display:inline-block;background:#1f8a4c;color:#fff;text-decoration:none;font-weight:800;padding:10px 16px;border-radius:10px">WhatsApp IT owner: paid</a>` : ""}
&nbsp;<a href="https://${SITE}/admin/payments" style="display:inline-block;background:#5b2be0;color:#fff;text-decoration:none;font-weight:800;padding:10px 16px;border-radius:10px">Open Payments</a></p>
</div></body></html>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RECEIPTS_FROM || `FUT Homes <receipts@${SITE}>`,
        to: [to],
        reply_to: p.student_email,
        subject: `💰 ${formatNaira(p.amount)} paid: ${KIND_LABEL[p.kind]}, #${p.room_snapshot.code} (${p.student_name})`,
        html,
      }),
    });
    if (!res.ok) console.error("Resend admin alert:", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("Admin alert failed", e);
    return false;
  }
}

// ---- IT rooms owner notifications -------------------------------------

export function itRoomLink(listingId: string): string {
  return `https://${SITE}/r/${listingCode(listingId)}`;
}

function itHtml(title: string, body: string, cta?: { label: string; url: string }, subtitle = "Your IT room"): string {
  return `<!doctype html><html><body style="margin:0;background:#f3eeff;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3eeff;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:2px solid #160b33;border-radius:18px;overflow:hidden">
<tr><td style="background:#5b2be0;padding:18px 20px;color:#ffffff"><div style="font-size:22px;font-weight:800">fut homes</div>
<div style="font-size:13px;opacity:.9">${esc(subtitle)}</div></td></tr>
<tr><td style="padding:20px">
<p style="margin:0 0 10px;font-size:18px;font-weight:800;color:#160b33">${esc(title)}</p>
<div style="font-size:14px;line-height:1.55;color:#160b33">${body}</div>
${cta ? `<p style="margin:20px 0 0"><a href="${cta.url}" style="display:inline-block;background:#5b2be0;color:#ffffff;text-decoration:none;font-weight:800;padding:12px 18px;border-radius:12px;border:2px solid #160b33">${esc(cta.label)}</a></p>` : ""}
<p style="margin:16px 0 0;font-size:12px;color:#4b3f6b">Questions? WhatsApp <a href="https://wa.me/${FUT_HOMES_WHATSAPP}" style="color:#5b2be0">+${FUT_HOMES_WHATSAPP}</a>. Only accept payment through FUT Homes for this room.</p>
</td></tr></table>
<p style="font-size:11px;color:#4b3f6b;margin:12px 0 0">FUT Homes · ${SITE}</p>
</td></tr></table></body></html>`;
}

async function sendItEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (!emailEnabled() || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RECEIPTS_FROM || `FUT Homes <receipts@${SITE}>`,
        to: [to],
        subject,
        html,
      }),
    });
    if (!res.ok) console.error("Resend IT email:", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("IT email failed", e);
    return false;
  }
}

const itRoomLine = (app: ItApplication) =>
  `${esc(app.area)} · ${formatNaira(app.price_6_months)} for 6 months · ${esc(formatItDate(app.available_from))} to ${esc(formatItDate(app.available_till))}`;

export async function sendItReceivedEmail(app: ItApplication): Promise<boolean> {
  if (!app.email) return false;
  const first = app.full_name.split(" ")[0];
  return sendItEmail(
    app.email,
    "We received your IT room application · FUT Homes",
    itHtml(
      `Thank you, ${first}. Application received.`,
      `<p>We have everything we need for your room:</p><p><strong>${itRoomLine(app)}</strong></p>
<p>FUT Homes will review your room and message you on WhatsApp (${esc(app.whatsapp)}) and by email. Please do not rent the room to anyone else until you hear from us.</p>`,
    ),
  );
}

export async function sendItListedEmail(app: ItApplication): Promise<boolean> {
  if (!app.email || !app.listing_id) return false;
  const first = app.full_name.split(" ")[0];
  const link = itRoomLink(app.listing_id);
  return sendItEmail(
    app.email,
    "Your room is now listed · FUT Homes",
    itHtml(
      `Good news, ${first}. Your room is listed.`,
      `<p>Your room is now on FUT Homes for students who need a place for about 6 months:</p>
<p><strong>${itRoomLine(app)}</strong></p>
<p>Share the link with anyone who may need it. We will message you as soon as someone pays. Please keep the room available and tell us at once if anything changes.</p>`,
      { label: "See your room", url: link },
    ),
  );
}

export async function sendItPaidEmail(app: ItApplication): Promise<boolean> {
  if (!app.email) return false;
  const first = app.full_name.split(" ")[0];
  return sendItEmail(
    app.email,
    "Someone has paid for your room · FUT Homes",
    itHtml(
      `Someone has paid for your room, ${first}.`,
      `<p>A student has paid through FUT Homes for your room:</p>
<p><strong>${itRoomLine(app)}</strong></p>
<p><strong>You will receive ${formatNaira(app.price_6_months)}</strong> — your price for the 6 months. FUT Homes will message you on WhatsApp to arrange payment to you, keys and move-in. Please do not rent the room to anyone else, and make sure the room is ready by ${esc(formatItDate(app.available_from))}.</p>`,
    ),
  );
}

// New application alert for Rhema, with one-tap WhatsApp to the owner.
export async function sendAdminItApplicationAlert(app: ItApplication): Promise<boolean> {
  const to = process.env.ADMIN_EMAIL || "futmxhomes@gmail.com";
  const wa = whatsappLink(app.whatsapp, itWhatsappMessage(app, "received"));
  return sendItEmail(
    to,
    `New IT room application: ${app.area} (${app.full_name})`,
    itHtml(
      "New IT room application",
      `<p><strong>${esc(app.full_name)}</strong> · ${esc(app.whatsapp)}${app.email ? ` · ${esc(app.email)}` : ""}</p>
<p><strong>${itRoomLine(app)}</strong></p>
<p>Review it in admin, add your markup, then create the listing draft.</p>`,
      { label: "WhatsApp owner: received", url: wa },
    ),
  );
}

// ---- Room alerts ---------------------------------------------------------
// A seeker asked to be told when a room like theirs is listed. Plain
// params (not the RoomAlert type) so lib/room-alerts can import this
// without a cycle.

export async function sendRoomAlertEmail(input: {
  to: string;
  name: string | null;
  want: string;
  title: string;
  place: string | null;
  priceLabel: string;
  inspectionFee: number | null;
  link: string;
  stopUrl: string | null;
}): Promise<boolean> {
  if (!input.to) return false;
  const first = input.name?.trim().split(/\s+/)[0];
  const inspection = input.inspectionFee
    ? `Inspection is ${formatNaira(input.inspectionFee)}, paid through FUT Homes. `
    : "";
  return sendItEmail(
    input.to,
    `New room for you: ${input.title} · ${input.priceLabel} · FUT Homes`,
    itHtml(
      first ? `A room you asked for just listed, ${first}.` : "A room you asked for just listed.",
      `<p>You asked FUT Homes for: <strong>${esc(input.want)}</strong>.</p>
<p style="font-size:17px"><strong>${esc(input.title)}</strong>${input.place ? ` · ${esc(input.place)}` : ""}<br>
<strong style="color:#5b2be0">${esc(input.priceLabel)}</strong></p>
<p>Rooms like this go fast, so look now and book an inspection if it fits. ${inspection}Only pay through FUT Homes — never transfer money to an agent directly.</p>
${input.stopUrl ? `<p style="font-size:12px;color:#4b3f6b">Found a room already? <a href="${input.stopUrl}" style="color:#5b2be0">Stop these alerts</a>.</p>` : ""}`,
      { label: "See the room", url: input.link },
      "Room alert",
    ),
  );
}

// ---- Roommate matching ----------------------------------------------------
// Plain params (not the RoommateApplication type) so this file does not
// need another import; lib/roommates holds the shared shape.

export async function sendAdminRoommateAlert(input: {
  name: string;
  whatsapp: string;
  email: string | null;
  summary: string;
  notes: string | null;
}): Promise<boolean> {
  const to = process.env.ADMIN_EMAIL || "futmxhomes@gmail.com";
  const wa = whatsappLink(
    input.whatsapp,
    `Hello ${input.name.trim().split(/\s+/)[0]}, this is FUT Homes. You asked us to find you a roommate. We are looking through the students who applied and will introduce you on WhatsApp once we find someone who fits your budget and area.`,
  );
  return sendItEmail(
    to,
    `New roommate application: ${input.name}`,
    itHtml(
      "New roommate application",
      `<p><strong>${esc(input.name)}</strong> · ${esc(input.whatsapp)}${input.email ? ` · ${esc(input.email)}` : ""}</p>
<p><strong>${esc(input.summary)}</strong></p>
${input.notes ? `<p>Note: ${esc(input.notes)}</p>` : ""}
<p>Review it in admin under Roommates, check the suggested matches, then introduce them on WhatsApp.</p>`,
      { label: "WhatsApp student: received", url: wa },
      "Roommate matching",
    ),
  );
}

export async function sendRoommateConfirmation(input: {
  to: string;
  name: string;
  summary: string;
}): Promise<boolean> {
  if (!input.to) return false;
  const first = input.name.trim().split(/\s+/)[0];
  return sendItEmail(
    input.to,
    "We received your roommate application · FUT Homes",
    itHtml(
      `Thank you, ${first}. Application received.`,
      `<p>You asked FUT Homes to find you a roommate:</p><p><strong>${esc(input.summary)}</strong></p>
<p>We match students by hand — real people, not an algorithm. When we find someone who fits your budget, area and lifestyle, we will introduce you both on WhatsApp. Your details are never public and are only shared with a matched student after you both agree.</p>
<p>Found a roommate already, or your budget changed? Reply to this email or message us on WhatsApp so we can update your application.</p>`,
      { label: "See shared rooms open now", url: `https://${SITE}/roommates` },
      "Roommate matching",
    ),
  );
}
