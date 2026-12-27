import { formatNaira, listingCode } from "@/lib/options";
import { SITE_HOST } from "@/lib/share";

export type AvailabilityRoom = {
  id: string;
  title: string;
  area: string | null;
  price: number;
  confirmed_at: string | null;
};

function confirmedText(iso: string | null) {
  if (!iso) return "not confirmed yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "not confirmed yet";
  return `last confirmed ${d.toLocaleDateString("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" })}`;
}

// One WhatsApp message per agent covering ALL their rooms that need
// checking, numbered so the agent can identify each room and reply
// "1 yes, 2 no" if they cannot log in to the portal.
export function availabilityMessage(agentName: string, rooms: AvailabilityRoom[]) {
  const first = agentName.trim().split(/\s+/)[0] || "there";
  const lines = rooms.map(
    (r, i) =>
      `${i + 1}. ${r.title}${r.area ? ` — ${r.area}` : ""} — ${formatNaira(r.price)}\n   https://${SITE_HOST}/r/${listingCode(r.id)} (${confirmedText(r.confirmed_at)})`,
  );
  return [
    `Hi ${first}, it's FUT Homes. Please confirm if these ${rooms.length === 1 ? "room is" : `${rooms.length} rooms are`} still available. Students are looking.`,
    "",
    ...lines,
    "",
    `Please login at https://${SITE_HOST}/agent and tap "Still available" or "Not available anymore" on each room.`,
    `If you cannot login, just reply here like this: 1 yes, 2 no.`,
    "",
    "Thank you.",
    "FUT Homes",
  ].join("\n");
}
