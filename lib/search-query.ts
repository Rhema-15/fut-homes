// Natural-language search (2026-12-26, Rhema): students type what they
// want in their own words — "self-contain in GK under 300k with water" —
// and the sentence becomes the same filters the picker sets. Researched
// pattern (Airbnb / RentCafe): parse words into existing filters, apply
// them at once, ignore words with no matching filter instead of failing.
// Deterministic rules, no AI API: fast, free, works on slow phones.
// Location is only ever resolved against the known lookup below —
// geography is never guessed, and nearest campus never decides search.

import { AMENITIES, type Amenity } from "@/lib/amenities";
import { LOCATIONS, type LocationId } from "@/lib/locations";
import { ROOM_TYPES, formatNaira, type RoomType } from "@/lib/options";
import type { Sort } from "@/lib/sorts";

export type ParsedQuery = {
  location: LocationId | null;
  area: string | null;
  type: RoomType | null;
  max: number | null;
  sort: Sort | null;
  amenities: Amenity[];
  gender: "male" | "female" | null;
  keywords: string[];
  // Human labels for the "You searched" chips, in reading order.
  understood: string[];
};

// Longest phrases first so "front of school" wins over "school" leftovers
// and "gidan kwano" wins over "gk" style short forms.
const LOCATION_PHRASES: { phrases: string[]; location: LocationId; area: string | null }[] = [
  { phrases: ["front of school"], location: "gk", area: "Front of School" },
  { phrases: ["gidan kwano"], location: "gk", area: null },
  { phrases: ["gidan painti"], location: "gidan_painti", area: null },
  { phrases: ["gidan mangoro"], location: "gidan_mangoro", area: null },
  { phrases: ["talba road", "talba"], location: "gk", area: "Talba Road" },
  { phrases: ["kff road", "kff"], location: "gk", area: "KFF" },
  { phrases: ["painti"], location: "gidan_painti", area: null },
  { phrases: ["mangoro"], location: "gidan_mangoro", area: null },
  { phrases: ["bosso"], location: "bosso", area: null },
  { phrases: ["dama"], location: "dama", area: null },
  { phrases: ["gk"], location: "gk", area: null },
];

const TYPE_PHRASES: { pattern: RegExp; type: RoomType }[] = [
  { pattern: /\broom (?:and|&) parlou?r\b|\bparlou?r\b/, type: "room_parlour" },
  { pattern: /\bself ?contain(?:ed)?\b|\bselfcon\b/, type: "self_contain" },
  { pattern: /\bshared\b|\broommate\b|\bsquatter\b|\bsharing\b/, type: "shared" },
  { pattern: /\bsingle(?: room)?\b/, type: "single_room" },
  { pattern: /\bflat\b|\bapartment\b|\b\d ?bed(?:room)?\b|\b(?:one|two|three) bedroom\b/, type: "flat" },
];

// Order matters: "water heater" before "water", "toilet inside" whole.
const AMENITY_PHRASES: { pattern: RegExp; amenity: Amenity }[] = [
  { pattern: /\bwater heater\b|\bheater\b/, amenity: "water_heater" },
  { pattern: /\bown transformer\b|\btransformer\b/, amenity: "own_transformer" },
  { pattern: /\btoilet inside\b|\bwc inside\b|\bown toilet\b|\btoilet\b|\bwc\b/, amenity: "toilet_inside" },
  { pattern: /\brunning water\b|\bwater\b/, amenity: "running_water" },
  { pattern: /\bprepaid(?: meter)?\b|\bmeter\b/, amenity: "prepaid_meter" },
  { pattern: /\bfenced(?: and gated)?\b|\bgated\b|\bfence\b/, amenity: "fenced" },
  { pattern: /\bpop(?: ceiling)?\b/, amenity: "pop_ceiling" },
  { pattern: /\btiled\b|\btiles?\b/, amenity: "tiled" },
  { pattern: /\bkitchen\b/, amenity: "kitchen" },
  { pattern: /\bsecurity\b/, amenity: "security" },
  { pattern: /\bwardrobe\b/, amenity: "wardrobe" },
];

const STOPWORDS = new Set([
  "i", "me", "my", "we", "want", "need", "looking", "look", "searching", "find", "get", "show",
  "for", "a", "an", "the", "in", "at", "on", "near", "around", "with", "and", "or", "of", "to",
  "room", "rooms", "house", "place", "please", "abeg", "fut", "futminna", "minna", "student",
  "students", "accommodation", "available", "rent", "year", "yearly", "per", "annum", "is", "are",
  "any", "some", "good", "nice", "best", "only", "just", "that", "this", "it", "be", "have", "has",
]);

export function parseQuery(raw: string): ParsedQuery {
  // Normalise: lowercase, hyphens become spaces ("self-contain"),
  // thousand commas dropped ("250,000"), other punctuation dropped
  // (keeping the dot in "1.5m").
  let text = ` ${raw
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[-_/]+/g, " ")
    .replace(/[^a-z0-9₦.& ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;

  // Blank out a matched span so its words can't match twice or leak
  // into keywords.
  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const m = text.match(pattern);
    if (m && m.index !== undefined) {
      text = text.slice(0, m.index) + " ".repeat(m[0].length) + text.slice(m.index + m[0].length);
    }
    return m;
  };

  const understood: string[] = [];

  // "Cheap" means cheapest first. Taken before budget so "low budget"
  // isn't read as a budget cue with no number.
  let sort: Sort | null = null;
  if (take(/\bcheap(?:est)?\b|\baffordable\b|\blow budget\b|\bbudget friendly\b/)) {
    sort = "price";
  }
  if (take(/\bexpensive\b|\bluxury\b|\bluxurious\b|\bpremium\b|\bclassy\b|\bfinest\b|\bbiggest\b/)) {
    sort = "price_desc";
  }

  // Room type before budget, so "2 bedroom" isn't read as money.
  let type: RoomType | null = null;
  for (const { pattern, type: t } of TYPE_PHRASES) {
    if (take(pattern)) {
      type = t;
      understood.push(ROOM_TYPES[t]);
      break;
    }
  }

  // Budget: "under 300k", "below ₦250,000", "max 1.5m", bare "300k",
  // or a plain big number. After a cue word a small number means
  // thousands ("under 300" = ₦300,000), the way students say it.
  let max: number | null = null;
  const budget = take(
    /\b(under|below|max(?:imum)?|less than|not more than|up to|within|budget(?: of)?)?\s*(?:₦|ngn|naira)?\s*(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/,
  );
  if (budget) {
    const cue = budget[1];
    const value = Number(budget[2]);
    const suffix = budget[3];
    if (suffix === "k" || suffix === "thousand") max = Math.round(value * 1_000);
    else if (suffix === "m" || suffix === "million") max = Math.round(value * 1_000_000);
    else if (value >= 10_000) max = Math.round(value);
    else if (cue && value >= 50) max = Math.round(value * 1_000);
    if (max !== null && max > 0) understood.push(`Up to ${formatNaira(max)}`);
    else max = null;
  }

  // Location from the known lookup only.
  let location: LocationId | null = null;
  let area: string | null = null;
  for (const entry of LOCATION_PHRASES) {
    const hit = entry.phrases.some((p) => take(new RegExp(`\\b${p}\\b`)));
    if (hit) {
      location = entry.location;
      area = entry.area;
      understood.push(area ? `${area}, ${LOCATIONS[location].label}` : LOCATIONS[location].full);
      break;
    }
  }

  // Gender, for shared rooms. Female first: it contains "male".
  let gender: ParsedQuery["gender"] = null;
  if (take(/\bfemales?\b|\blad(?:y|ies)\b|\bwomen\b|\bgirls?\b/)) gender = "female";
  else if (take(/\bmales?\b|\bmen\b|\bguys?\b|\bboys?\b/)) gender = "male";
  if (gender) understood.push(gender === "male" ? "Male roommates" : "Female roommates");

  const amenities: Amenity[] = [];
  for (const { pattern, amenity } of AMENITY_PHRASES) {
    if (take(pattern) && !amenities.includes(amenity)) {
      amenities.push(amenity);
      understood.push(AMENITIES[amenity]);
    }
  }

  // Whatever meaningful words are left become keywords. They only
  // drive the search when nothing structured was recognised (see
  // searchListings) — recognised filters always win.
  const keywords = [
    ...new Set(
      text
        .split(/\s+/)
        .map((w) => w.replace(/^\.+|\.+$/g, ""))
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w)),
    ),
  ].slice(0, 5);

  if (sort === "price") understood.push("Cheapest first");
  if (sort === "price_desc") understood.push("Most expensive first");

  return { location, area, type, max, sort, amenities, gender, keywords, understood };
}

// True when the sentence gave us at least one real filter.
export function hasStructuredCriteria(p: ParsedQuery): boolean {
  return !!(p.location || p.type || p.max || p.gender || p.amenities.length > 0);
}
