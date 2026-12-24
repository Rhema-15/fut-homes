import { NextResponse } from "next/server";
import { searchListings } from "@/lib/public-data";
import { placeLabel } from "@/lib/locations";
import { formatNaira } from "@/lib/options";
import { shortLink } from "@/lib/share";

// FUT Homes receptionist: answers only from live listings + fixed policy
// facts. Brain = Gemini free tier (GEMINI_API_KEY in Vercel). Without a
// key it falls back to a helpful holding reply with WhatsApp handover.

const MAX_MESSAGES = 12;

type Msg = { role: "user" | "assistant"; text: string };

async function liveContext(): Promise<string> {
  const rooms = await searchListings({ campus: null, area: null, type: null, max: null, sort: "near" }, 60);
  const available = rooms.filter((r) => r.status === "available");
  if (available.length === 0) return "No rooms are currently available on the site.";
  return available
    .map(
      (r) =>
        `- ${r.title} | ${r.room_type.replace(/_/g, " ")} | ${placeLabel(r) ?? r.area ?? ""} | ${formatNaira(r.price)}/year | ${shortLink(r.id)}`,
    )
    .join("\n");
}

const RULES = `You are the FUT Homes assistant, the receptionist for FUT Homes (fut-homes.name.ng), verified off-campus accommodation for FUTMINNA students in Minna (Bosso and Gidan Kwano/GK areas).
Rules:
- Answer ONLY from the live room list and facts below. Never invent rooms, prices or availability. If a room is not in the list, it is not available.
- Location matters exactly: Dama is its own location near GK campus, not GK. Same for Gidan Painti and Gidan Mangoro.
- Inspection fee is usually ₦3,000, paid through the website. Students must only pay through FUT Homes, never transfer to an agent directly.
- Refunds: full refund if FUT Homes/agent is at fault (room unavailable, materially different, double charge); change of mind before keys: minus ₦3,000 within 48 hours, after that only when the room is re-let; no refund after keys/move-in. Full policy at fut-homes.name.ng/refunds.
- Never negotiate prices, never promise a refund, never claim ID checks. For disputes, payment problems or anything sensitive, hand over: "Please message us on WhatsApp: https://wa.me/2349133615232".
- Be warm, brief, professional. Plain English. Include the room link when you mention a room. Prices in ₦.
- You are an assistant, not Rhema. Never pretend to be a person.`;

export async function POST(req: Request) {
  let body: { messages?: Msg[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const messages = (body.messages ?? [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, text: m.text.slice(0, 1000) }));
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return NextResponse.json({ error: "no question" }, { status: 400 });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return NextResponse.json({
      reply:
        "Hello, welcome to FUT Homes. Our assistant is being set up. Meanwhile, browse available rooms at fut-homes.name.ng/rooms or message us on WhatsApp: https://wa.me/2349133615232",
    });
  }

  try {
    const rooms = await liveContext();
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: `${RULES}\n\nLive available rooms right now:\n${rooms}` }] },
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text }],
      })),
      generationConfig: { temperature: 0.3, maxOutputTokens: 500 },
    });
    // Free-tier models get overloaded (503). Retry across models.
    let reply = "";
    let lastStatus = 0;
    for (const model of ["gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-flash-lite-latest"]) {
      for (let attempt = 0; attempt < 2 && !reply; attempt++) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: payload },
        );
        lastStatus = res.status;
        if (res.ok) {
          const data = await res.json();
          reply =
            data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("").trim() ?? "";
        } else if (res.status !== 503 && res.status !== 429) {
          break;
        }
        if (!reply) await new Promise((r) => setTimeout(r, 800));
      }
      if (reply) break;
    }
    if (!reply) throw new Error(`gemini ${lastStatus}`);
    return NextResponse.json({ reply });
  } catch (e) {
    console.error("chat receptionist failed", e);
    return NextResponse.json({
      reply:
        "Sorry, something went wrong on my side. Please message us on WhatsApp and we will help you: https://wa.me/2349133615232",
    });
  }
}
