import { NextResponse, after } from "next/server";
import { isLocation, LOCATIONS } from "@/lib/locations";
import { formatNaira, normalizeWhatsapp } from "@/lib/options";
import {
  isPublicCardLive,
  listedSharePrice,
  staySummary,
  type RoommateApplication,
} from "@/lib/roommates";
import { secretClient } from "@/lib/supabase/admin";

// Show interest in a public roommate card. The interest is recorded
// for admin (roommate_card_interests, migration 027) and emailed to
// FUT Homes; the student then continues on FUT Homes WhatsApp.
// The card owner's name/number/lodge never leave the server.
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 10;
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many tries. Message us on WhatsApp instead." }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const cardId = str(body.card_id);
  const name = str(body.name).slice(0, 120);
  const whatsapp = normalizeWhatsapp(str(body.whatsapp));
  if (!/^[0-9a-f-]{36}$/i.test(cardId)) return NextResponse.json({ error: "That card is not available." }, { status: 400 });
  if (name.length < 2) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  if (!whatsapp) return NextResponse.json({ error: "Enter a valid WhatsApp number, like 0803 123 4567." }, { status: 400 });

  let db;
  try {
    db = secretClient();
  } catch {
    return NextResponse.json({ error: "Message us on WhatsApp instead." }, { status: 503 });
  }
  const { data: card } = await db
    .from("roommate_applications")
    .select("*")
    .eq("id", cardId)
    .maybeSingle<RoommateApplication>();
  if (!card || !isPublicCardLive(card)) {
    return NextResponse.json({ error: "That card is no longer open. See other cards or request a room." }, { status: 404 });
  }

  // Record for admin. Before migration 027 the table may not exist —
  // the email alert below still carries the interest, so nothing is lost.
  const { error } = await db.from("roommate_card_interests").insert({
    application_id: card.id,
    name,
    whatsapp,
  });
  if (error) console.error("Roommate card interest insert:", error.code, error.message);

  const area = isLocation(card.location) ? LOCATIONS[card.location].full : card.location;
  const summary = `INTEREST in public roommate card · ${card.gender} · ${area} · ${formatNaira(listedSharePrice(card))} listed · ${staySummary(card) ?? "length not stated"} · card ${card.id.slice(0, 8)}`;
  after(async () => {
    const { sendAdminRoommateAlert } = await import("@/lib/email");
    await sendAdminRoommateAlert({ name, whatsapp, email: null, summary, notes: null });
  });
  return NextResponse.json({ ok: true });
}
