import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { type Payment, KIND_LABEL, receiptNumber } from "@/lib/payments";
import { FUT_HOMES_WHATSAPP } from "@/lib/contact";

export const SITE = "fut-homes.name.ng";

export function paidDate(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function channelLabel(channel: string | null): string {
  switch (channel) {
    case "card":
      return "Card";
    case "bank_transfer":
      return "Bank transfer";
    case "bank":
      return "Bank account";
    case "ussd":
      return "USSD";
    case "qr":
      return "QR";
    default:
      return channel ? channel.replace(/_/g, " ") : "Paystack";
  }
}

export function phoneDisplay(digits: string): string {
  const local = digits.startsWith("234") ? "0" + digits.slice(3) : digits;
  return local.replace(/^(\d{4})(\d{3})(\d+)$/, "$1 $2 $3");
}

export function roomLine(p: Payment): string {
  const r = p.room_snapshot;
  return `${r.type_label}${r.place ? ` in ${r.place}` : ""}`;
}

// The built-in PDF fonts have no ₦ sign, so the PDF says NGN.
function ngn(amount: number): string {
  return "NGN " + Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const INK = rgb(0x16 / 255, 0x0b / 255, 0x33 / 255);
const VIOLET = rgb(0x5b / 255, 0x2b / 255, 0xe0 / 255);
const MUTED = rgb(0.42, 0.39, 0.5);
const LILAC = rgb(0xf3 / 255, 0xee / 255, 0xff / 255);
const WHITE = rgb(1, 1, 1);

export async function receiptPdf(p: Payment): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`FUT Homes receipt ${receiptNumber(p.receipt_no)}`);
  doc.setAuthor("FUT Homes");
  const page = doc.addPage([595, 842]); // A4
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const W = 595;
  const M = 48;

  const text = (s: string, x: number, y: number, size: number, font = reg, color = INK) =>
    page.drawText(s, { x, y, size, font, color });
  const right = (s: string, xRight: number, y: number, size: number, font = reg, color = INK) =>
    text(s, xRight - font.widthOfTextAtSize(s, size), y, size, font, color);
  // Keeps long names inside the page.
  const fit = (s: string, size: number, font: typeof reg, max: number) => {
    let out = s;
    while (out.length > 3 && font.widthOfTextAtSize(out, size) > max) out = out.slice(0, -2);
    return out === s ? s : out.trimEnd() + "…";
  };

  // Header band
  page.drawRectangle({ x: 0, y: 842 - 130, width: W, height: 130, color: VIOLET });
  text("fut homes", M, 842 - 66, 30, bold, WHITE);
  text("Verified rooms near FUTMINNA", M, 842 - 90, 11, reg, WHITE);
  right("RECEIPT", W - M, 842 - 62, 22, bold, WHITE);
  right(receiptNumber(p.receipt_no), W - M, 842 - 84, 12, bold, WHITE);

  let y = 842 - 172;
  text("PAID", M, y, 11, bold, VIOLET);
  text(paidDate(p.paid_at), M + 40, y, 11, reg, INK);
  y -= 34;

  // Two columns: who paid, what for
  const col2 = W / 2 + 8;
  text("PAID BY", M, y, 9, bold, MUTED);
  text("FOR", col2, y, 9, bold, MUTED);
  y -= 18;
  text(fit(p.student_name, 13, bold, W / 2 - M - 16), M, y, 13, bold);
  text(fit(roomLine(p), 13, bold, W - M - col2), col2, y, 13, bold);
  y -= 17;
  text(fit(p.student_email, 11, reg, W / 2 - M - 16), M, y, 11);
  text(`Listing #${p.room_snapshot.code}`, col2, y, 11);
  y -= 16;
  text(phoneDisplay(p.student_phone), M, y, 11);
  if (p.room_snapshot.agent_name) text(fit(`Agent: ${p.room_snapshot.agent_name}`, 11, reg, W - M - col2), col2, y, 11);
  y -= 40;

  // Items
  page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 26, color: LILAC });
  text(KIND_LABEL[p.kind].toUpperCase(), M + 12, y, 9, bold, MUTED);
  right("AMOUNT", W - M - 12, y, 9, bold, MUTED);
  y -= 32;
  for (const item of p.items) {
    text(fit(item.label, 12, reg, W - 2 * M - 160), M + 12, y, 12);
    right(ngn(item.amount), W - M - 12, y, 12, bold);
    y -= 24;
  }
  page.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 1.5, color: INK, dashArray: [4, 3] });
  y -= 14;
  text("Total paid", M + 12, y, 15, bold);
  right(ngn(p.amount), W - M - 12, y, 18, bold, VIOLET);
  y -= 40;

  text("Payment method", M, y, 10, bold, MUTED);
  text(`${channelLabel(p.channel)} via Paystack`, M + 120, y, 10);
  y -= 16;
  text("Reference", M, y, 10, bold, MUTED);
  text(p.reference, M + 120, y, 10);
  y -= 16;
  text("Paid to", M, y, 10, bold, MUTED);
  text("FUT Homes", M + 120, y, 10);

  // Footer
  page.drawLine({ start: { x: M, y: 96 }, end: { x: W - M, y: 96 }, thickness: 1, color: LILAC });
  text("Thank you for booking with FUT Homes.", M, 74, 11, bold);
  text(
    `Questions about this payment? WhatsApp +${FUT_HOMES_WHATSAPP} and quote ${receiptNumber(p.receipt_no)}.`,
    M,
    57,
    10,
    reg,
    MUTED,
  );
  text(`${SITE}/receipt/${p.reference}`, M, 41, 9, reg, MUTED);

  return doc.save();
}
