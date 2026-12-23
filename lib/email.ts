import "server-only";
import { type Payment, KIND_LABEL, receiptNumber } from "@/lib/payments";
import { SITE, channelLabel, paidDate, roomLine, receiptPdf } from "@/lib/receipt";
import { FUT_HOMES_WHATSAPP } from "@/lib/contact";
import { formatNaira } from "@/lib/options";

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
export async function sendAdminPaymentAlert(p: Payment): Promise<boolean> {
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
</table>
<p style="margin:18px 0 0"><a href="https://wa.me/${phone}" style="display:inline-block;background:#1f8a4c;color:#fff;text-decoration:none;font-weight:800;padding:10px 16px;border-radius:10px">Message student</a>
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
