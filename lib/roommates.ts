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
  // Migration 026: a has-room application is basically a listing, so
  // it needs the listing facts — when the roommate can move in, how
  // long the share covers, and permission to list it publicly.
  // budget is the TOTAL amount for stay_months (legacy rows were
  // per year, stay_months null). For has_room it is the OWNER's
  // amount; the public/listed share adds ROOMMATE_MARKUP. For
  // needs_room it is the seeker's total budget.
  move_in_date?: string | null; // YYYY-MM-DD
  stay_months?: number | null;
  // Migration 031 price clarity (has_room): total_rent is the WHOLE
  // room rent for stay_months, occupants is how many people share
  // it in total (including the incoming roommate). budget stays
  // the incoming person's owner share = total_rent / occupants, so
  // older code/matching keep working. Legacy rows: both null, and
  // budget may have been entered as total rent by mistake — admin
  // flags those for confirmation instead of guessing.
  total_rent?: number | null;
  occupants?: number | null;
  // Migration 032 (Giftobosss feedback, 2027-01-01): a room of 3 may
  // already hold the applicant + one person, with 1 spot left.
  // already_occupants counts everyone already in the room INCLUDING
  // the applicant; spots left = occupants - already_occupants.
  already_occupants?: number | null;
  listing_permission?: boolean | null;
  listing_id?: string | null;
  // Migration 027 public card. Before it runs, approval state is kept
  // in a private admin_note token so cards still work (see below).
  public_card_status?: PublicCardStatus | null;
  public_card_expires_at?: string | null;
  public_card_refreshed_at?: string | null;
  status: RoommateStatus;
  matched_with: string | null;
  admin_note: string | null;
};

// Rhema's standard roommate markup (2026-12-27): a has-room
// student enters the amount they want; FUT Homes lists the share
// at owner amount + ₦10,000. Matching uses the listed total, so a
// seeker's budget is checked against what they would actually pay.
export const ROOMMATE_MARKUP = 10_000;

export function listedSharePrice(app: Pick<RoommateApplication, "budget" | "situation">): number {
  return app.situation === "has_room" ? app.budget + ROOMMATE_MARKUP : app.budget;
}

// Incoming person's share of the total rent, rounded to whole naira.
export function incomingShare(totalRent: number, occupants: number): number {
  if (!totalRent || !occupants || occupants < 1) return 0;
  return Math.round(totalRent / occupants);
}

export const OCCUPANT_OPTIONS = [2, 3, 4] as const;

// Spots still open for incoming roommates, or null when the counts
// are unknown/invalid (legacy rows — never guess).
export function spotsLeft(
  occupants: number | null | undefined,
  alreadyOccupants: number | null | undefined,
): number | null {
  if (!occupants || !alreadyOccupants) return null;
  if (alreadyOccupants < 1 || alreadyOccupants >= occupants) return null;
  return occupants - alreadyOccupants;
}

// "3 total · 2 already in the room · 1 spot left"
export function occupancyLabel(
  app: Pick<RoommateApplication, "occupants" | "already_occupants">,
): string | null {
  const spots = spotsLeft(app.occupants, app.already_occupants);
  if (!app.occupants || !app.already_occupants || spots === null) return null;
  return `${app.occupants} total · ${app.already_occupants} already in the room · ${spots} spot${spots > 1 ? "s" : ""} left`;
}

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
    // Pair kinds: has-room pairs ONLY with needs-room (per-person
    // share checked below). Two needs-room students can pair to
    // split a new room. Two has-room students never pair — each
    // already has a room. Unknown legacy rows are not suggested
    // until Rhema confirms their situation.
    if (!app.situation || !other.situation) continue;
    if (app.situation === "has_room" && other.situation === "has_room") continue;
    const pairKind: RoommateSuggestion["pairKind"] =
      app.situation !== other.situation ? "has+needs" : "same";
    const appPrice = listedSharePrice(app);
    const otherPrice = listedSharePrice(other);
    const combined = appPrice + otherPrice;
    if (pairKind === "has+needs") {
      // Seeker budget (their max share) must cover nearly the
      // LISTED incoming share (owner share + ₦10,000 markup).
      const holder = app.situation === "has_room" ? app : other;
      const seeker = holder === app ? other : app;
      if (seeker.budget < 0.9 * listedSharePrice(holder)) continue;
    } else {
      // Two seekers: combined budgets must reach a real shared
      // room total, or be close enough to split evenly.
      const within40 = Math.min(appPrice, otherPrice) >= 0.6 * Math.max(appPrice, otherPrice);
      const reachesRoom = cheapestSharedTotal !== null && combined >= cheapestSharedTotal;
      if (!within40 && !reachesRoom) continue;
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
      pairRank: pairKind === "has+needs" ? 0 : 1,
      budgetGap: Math.abs(appPrice - otherPrice),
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

// Every whole month 1–12: the public form is a slider (magnetic at
// 6 and 12), admin keeps a plain select of the same values.
export const STAY_MONTH_OPTIONS: readonly number[] = Array.from({ length: 12 }, (_, i) => i + 1);

export function stayLabel(months: number | null | undefined): string | null {
  if (!months) return null;
  if (months === 12) return "12 months (1 year)";
  return `${months} month${months === 1 ? "" : "s"}`;
}

// Exact end date: move-in + stay length, never "about". Uses UTC so
// the calendar date never shifts with timezone.
export function stayEndDate(moveIn: string | null | undefined, months: number | null | undefined): string | null {
  if (!moveIn || !months) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(moveIn);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + months, Number(m[3])));
  return d.toISOString().slice(0, 10);
}

export function formatStayDate(ymd: string | null | undefined): string | null {
  if (!ymd) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}

// Flexible move-in (2026-12-28): resumption dates are often unknown,
// so never show a false exact day. SpareRoom ads say "flexible move
// in date" / "available from end of January" — we say the month and
// that the exact date is to confirm. Stored as a private admin-note
// token (no migration needed); Munachi's placeholder note also counts.
const FLEX_TOKEN = /\[MOVEIN:flexible\]/;
export function isFlexibleMoveIn(app: Pick<RoommateApplication, "admin_note">): boolean {
  return FLEX_TOKEN.test(app.admin_note ?? "") || /resumption placeholder/i.test(app.admin_note ?? "");
}
export function withFlexibleToken(note: string | null, flexible: boolean): string {
  const clean = (note ?? "").replace(FLEX_TOKEN, "").replace(/\s+/g, " ").trim();
  return (flexible ? `[MOVEIN:flexible]${clean ? " " + clean : ""}` : clean).slice(0, 1000);
}
export function flexibleMoveInLabel(moveIn: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(moveIn ?? "");
  if (!m) return "Move in on resumption — exact date to confirm";
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  return `Move in ${months[Number(m[2]) - 1]} ${m[1]}, on resumption — exact date to confirm`;
}
// "Move in 4 Jan 2027 · 12 months · ends 4 Jan 2028", or flexible:
// "Move in January 2027, on resumption — exact date to confirm · 12 months"
export function staySummary(app: Pick<RoommateApplication, "move_in_date" | "stay_months" | "admin_note">): string | null {
  const parts: string[] = [];
  const flexible = isFlexibleMoveIn(app);
  if (flexible) parts.push(flexibleMoveInLabel(app.move_in_date));
  else if (app.move_in_date) parts.push(`Move in ${formatStayDate(app.move_in_date)}`);
  const label = stayLabel(app.stay_months);
  if (label) parts.push(label);
  if (!flexible) {
    const end = stayEndDate(app.move_in_date, app.stay_months);
    if (end) parts.push(`ends ${formatStayDate(end)}`);
  }
  return parts.length ? parts.join(" · ") : null;
}

// Why "Make listing" is blocked, or null when it can proceed.
// Rhema's rule: no video = no site listing.
export function makeListingBlocker(app: RoommateApplication): string | null {
  if (app.listing_id) return null;
  if (app.situation !== "has_room") return "Only a has-room student can become a listing.";
  if (!("listing_permission" in app)) return "Run migration 026 in Supabase first.";
  if (!app.video_path) return "No video — no site listing. Ask for a room video first.";
  if (!app.listing_permission) return "Student has not given permission to list the room publicly.";
  if (!app.lodge_name) return "Add the lodge name first.";
  if (!app.move_in_date || !app.stay_months) return "Add move-in date and length of stay first.";
  if (app.location === "anywhere") return "Set the room's area first.";
  return null;
}

// ---- Public roommate cards (CEO approved 2026-12-27) ----
// SpareRoom pattern: room-offered ads are public, contact stays
// through the platform, ads expire and must be renewed, taken rooms
// come down. FUT Homes version: owner permission required, area only
// (never name, number or lodge), admin approves each card, interest
// goes through FUT Homes, card expires after 14 days unless refreshed.
export type PublicCardStatus = "pending" | "approved" | "hidden";
export const PUBLIC_CARD_DAYS = 14;
const CARD_TOKEN = /\[CARD:(approved|hidden):([0-9T:.Z-]+)\]/;

export function publicCardState(app: RoommateApplication): { status: PublicCardStatus; expiresAt: string | null } {
  if (app.public_card_status) return { status: app.public_card_status, expiresAt: app.public_card_expires_at ?? null };
  const m = CARD_TOKEN.exec(app.admin_note ?? "");
  if (m) return { status: m[1] as PublicCardStatus, expiresAt: m[2] };
  return { status: "pending", expiresAt: null };
}
export function withCardToken(note: string | null, status: "approved" | "hidden", expiresAt: string): string {
  const clean = (note ?? "").replace(CARD_TOKEN, "").trim();
  return `[CARD:${status}:${expiresAt}]${clean ? " " + clean : ""}`.slice(0, 1000);
}
export function stripCardToken(note: string | null): string {
  return (note ?? "").replace(CARD_TOKEN, "").replace(FLEX_TOKEN, "").trim();
}
export function publicCardBlocker(app: RoommateApplication): string | null {
  if (app.situation !== "has_room") return "Only a has-room student gets a public card.";
  if (app.status !== "new") return "Student is no longer looking.";
  if (!app.listing_permission) return "Owner permission not given yet — ask first, then tick Listing permission.";
  if (app.location === "anywhere") return "Set the room's area first.";
  if (!app.move_in_date || !app.stay_months) return "Add move-in date and length first.";
  return null;
}
export function isPublicCardLive(app: RoommateApplication, now = new Date()): boolean {
  if (publicCardBlocker(app)) return false;
  const { status, expiresAt } = publicCardState(app);
  return status === "approved" && !!expiresAt && new Date(expiresAt) > now;
}
export function publicCardExpiry(from = new Date()): string {
  return new Date(from.getTime() + PUBLIC_CARD_DAYS * 86_400_000).toISOString();
}
