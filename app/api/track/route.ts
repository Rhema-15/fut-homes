import { secretClient } from "@/lib/supabase/admin";

// Lightweight, privacy-friendly analytics beacon.
// Stores only: event type, room id (if any), page path, referring site name.
// No names, phone numbers, IP addresses or device IDs are stored.
const EVENTS = new Set(["page_view", "room_view", "whatsapp_click"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      event?: string;
      listingId?: string;
      path?: string;
      referrer?: string;
    };
    if (!body.event || !EVENTS.has(body.event)) {
      return new Response(null, { status: 204 });
    }
    let referrerHost: string | null = null;
    if (body.referrer) {
      try {
        const host = new URL(body.referrer).hostname.replace(/^www\./, "");
        // Same-site referrers are not a traffic source.
        if (host && !host.endsWith("fut-homes.name.ng")) referrerHost = host.slice(0, 120);
      } catch {
        referrerHost = null;
      }
    }
    await secretClient().from("analytics_events").insert({
      event_type: body.event,
      listing_id: body.listingId && UUID.test(body.listingId) ? body.listingId : null,
      path: typeof body.path === "string" ? body.path.slice(0, 200) : null,
      referrer_host: referrerHost,
    });
  } catch {
    // Analytics must never break the student's page (e.g. before
    // migration 024 has been run). Fail silently.
  }
  return new Response(null, { status: 204 });
}
