import { NextResponse } from "next/server";
import { searchListings } from "@/lib/public-data";
import { placeLabel } from "@/lib/locations";
import { formatNaira } from "@/lib/options";
import { shortLink } from "@/lib/share";
import { RECEPTIONIST_RULES, WHATSAPP_HANDOVER } from "@/lib/receptionist-knowledge";

// FUT Homes receptionist: answers only from live listings + the feature
// registry in lib/receptionist-knowledge.ts. STANDING RULE: teach it
// every new feature in the same push that ships the feature.
// Brain = Gemini free tier (GEMINI_API_KEY in Vercel). Without a key it
// falls back to a helpful holding reply with WhatsApp handover.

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
        "Hello, welcome to FUT Homes. Browse rooms at fut-homes.name.ng/rooms, request a room that is not listed at fut-homes.name.ng/request, find a roommate at fut-homes.name.ng/roommates, or message us on WhatsApp: https://wa.me/2349133615232",
    });
  }

  try {
    const rooms = await liveContext();
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: `${RECEPTIONIST_RULES}\n\nLive available rooms right now:\n${rooms}` }] },
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text }],
      })),
      generationConfig: { temperature: 0.3, maxOutputTokens: 500 },
    });
    // Free-tier models get overloaded (503). Retry across models.
    let reply = "";
    let lastStatus = 0;
    for (const model of ["gemini-2.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"]) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, signal: AbortSignal.timeout(9000) },
        );
        lastStatus = res.status;
        if (res.ok) {
          const data = await res.json();
          reply =
            data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("").trim() ?? "";
          if (reply) break;
        }
      } catch {
        lastStatus = 0; // timeout/network: try next model
      }
    }
    if (!reply) throw new Error(`gemini ${lastStatus}`);
    return NextResponse.json({ reply });
  } catch (e) {
    console.error("chat receptionist failed", e);
    return NextResponse.json({
      reply: `Sorry, something went wrong on my side. ${WHATSAPP_HANDOVER}`,
    });
  }
}
