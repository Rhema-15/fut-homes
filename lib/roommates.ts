// Roommate matching: students who cannot afford a room alone apply on
// /roommates, FUT Homes matches them by hand (real people, no fake
// algorithm), introduces matches on WhatsApp and shows shared rooms
// that fit both budgets. Shared shape for the form, API and admin.

export type RoommateStatus = "new" | "matched" | "closed";

// The first split, like SpareRoom's "rooms for rent" vs "room wanted":
// a student either HAS a room and needs a roommate, or NEEDS a room
// and a roommate. Legacy applications (before 2026-12-27) have null —
// admin shows "Not stated — ask" rather than guessing.
export type RoommateSituation = "has_room" | "needs_room";

export const SITUATIONS: Record<RoommateSituation, string> = {
  has_room: "I have a room, I need a roommate",
  needs_room: "I need a room and a roommate",
};

export const SITUATION_BADGE: Record<RoommateSituation, string> = {
  has_room: "HAS ROOM",
  needs_room: "NEEDS ROOM",
};

export type RoommateApplication = {
  id: string;
  created_at: string;
  name: string;
  whatsapp: string;
  email: string | null;
  gender: "male" | "female";
  level: string | null;
  budget: number;
  location: string; // a LOCATIONS id, or "anywhere"
  room_type_pref: string;
  sleep: string;
  study: string;
  cleanliness: string;
  social: string;
  notes: string | null;
  // Optional so rows read before migration 025 (or legacy rows) type-check.
  situation?: RoommateSituation | null;
  lodge_name?: string | null;
  video_path?: string | null;
  status: RoommateStatus;
  matched_with: string | null;
  admin_note: string | null;
};

export const GENDERS = { male: "Male", female: "Female" } as const;

export const LEVELS = ["100L", "200L", "300L", "400L", "500L"] as const;

export const ROOM_TYPE_PREFS = {
  shared: "Shared room (a space in a room)",
  self_contain: "Self-contain to share",
  flat: "Flat to share",
  any: "Any of these",
} as const;

export const SLEEP_OPTIONS = {
  early: "Sleep early",
  late: "Sleep late",
  flexible: "Flexible",
} as const;

export const STUDY_OPTIONS = {
  quiet: "Quiet room to study",
  music_ok: "Music / noise is fine",
  flexible: "Flexible",
} as const;

export const CLEANLINESS_OPTIONS = {
  very_tidy: "Very tidy",
  normal: "Normal",
  relaxed: "Relaxed",
} as const;

export const SOCIAL_OPTIONS = {
  quiet_home: "Quiet home, few visitors",
  visitors_ok: "Visitors are welcome",
} as const;

export const ROOMMATE_STATUS_LABEL: Record<RoommateStatus, string> = {
  new: "Looking",
  matched: "Matched",
  closed: "Closed",
};

export type RoommateSuggestion = {
  app: RoommateApplication;
  score: number; // lifestyle answers that match, out of 4
  matchedOn: string[]; // e.g. ["sleep", "cleanliness"]
  combinedBudget: number;
  // "has+needs" pairs first, then pairs involving a legacy unknown,
  // then same-situation pairs (two seekers splitting a new room).
  pairKind: "has+needs" | "unknown" | "same";
};

// Suggested matches for one open application, for Rhema to review —
// nothing is sent to students automatically. A suggestion must be:
// - still looking (status "new") and the same gender
// - location-compatible: same location, or either side said Anywhere
// - budget-compatible: budgets within 40% of each other, OR the two
//   budgets added together reach the cheapest shared room's total
//   (shared listings are priced per person's share, so the caller
//   passes 2x the cheapest share as the room total)
// Ranked by lifestyle score (sleep/study/cleanliness/social answers
// that match, flexible counts as matching anything), then by how
// close the budgets are.
export function suggestedMatches(
  app: RoommateApplication,
  all: RoommateApplication[],
  cheapestSharedTotal: number | null,
): RoommateSuggestion[] {
  if (app.status !== "new") return [];
  const fields = [
    ["sleep", "sleep"],
    ["study", "study"],
    ["cleanliness", "cleanliness"],
    ["social", "social"],
  ] as const;
  const out: (RoommateSuggestion & { budgetGap: number; pairRank: number })[] = [];
  for (const other of all) {
    if (other.id === app.id || other.status !== "new") continue;
    if (other.gender !== app.gender) continue;
    const locationOk =
      app.location === "anywhere" || other.location === "anywhere" || app.location === other.location;
    if (!locationOk) continue;
    const combined = app.budget + other.budget;
    const within40 = Math.min(app.budget, other.budget) >= 0.6 * Math.max(app.budget, other.budget);
    const reachesRoom = cheapestSharedTotal !== null && combined >= cheapestSharedTotal;
    if (!within40 && !reachesRoom) continue;
    // Has-room + needs-room: the seeker's budget must cover (nearly)
    // the share price the room holder is asking — budget field means
    // "share price" for has_room and "my budget" for needs_room.
    const pairKind: RoommateSuggestion["pairKind"] =
      app.situation && other.situation
        ? app.situation !== other.situation
          ? "has+needs"
          : "same"
        : "unknown";
    if (pairKind === "has+needs") {
      const holder = app.situation === "has_room" ? app : other;
      const seeker = holder === app ? other : app;
      if (seeker.budget < 0.9 * holder.budget) continue;
    }
    const matchedOn: string[] = [];
    for (const [key, label] of fields) {
      if (app[key] === other[key] || app[key] === "flexible" || other[key] === "flexible") {
        matchedOn.push(label);
      }
    }
    out.push({
      app: other,
      score: matchedOn.length,
      matchedOn,
      combinedBudget: combined,
      pairKind,
      pairRank: pairKind === "has+needs" ? 0 : pairKind === "unknown" ? 1 : 2,
      budgetGap: Math.abs(app.budget - other.budget),
    });
  }
  return out
    .sort((a, b) => a.pairRank - b.pairRank || b.score - a.score || a.budgetGap - b.budgetGap)
    .slice(0, 3)
    .map((s) => ({
      app: s.app,
      score: s.score,
      matchedOn: s.matchedOn,
      combinedBudget: s.combinedBudget,
      pairKind: s.pairKind,
    }));
}

// One-tap WhatsApp intro Rhema can send a student (no WhatsApp
// Business API yet, so he taps send). Clean English, company tone.
export function roommateWhatsappMessage(app: RoommateApplication): string {
  const first = app.name.trim().split(/\s+/)[0];
  if (app.situation === "has_room") {
    return `Hello ${first}, this is FUT Homes. You asked us to find a roommate for your room${app.lodge_name ? ` at ${app.lodge_name}` : ""}. We are looking through the students who applied and will introduce you on WhatsApp once we find someone who fits. Please tell us if the room gets taken.`;
  }
  return `Hello ${first}, this is FUT Homes. You asked us to find you a roommate. We are looking through the students who applied and will introduce you on WhatsApp once we find someone who fits your budget and area. Please tell us if anything changes.`;
}
