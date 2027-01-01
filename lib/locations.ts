// The places students search by. Top locations are fixed here. Sub-areas
// (streets, junctions) come from listings, plus the ones we already know.

export const LOCATIONS = {
  gk: { label: "GK", full: "Gidan Kwano (GK)", areas: ["Talba Road", "KFF Road", "Front of School", "Living Faith", "Perfect Touch", "RCF Area"] },
  dama: { label: "Dama", full: "Dama", areas: [] },
  gidan_painti: { label: "Gidan Painti", full: "Gidan Painti", areas: [] },
  bosso: { label: "Bosso", full: "Bosso", areas: [] },
  gidan_mangoro: { label: "Gidan Mangoro", full: "Gidan Mangoro", areas: [] },
} as const satisfies Record<string, { label: string; full: string; areas: readonly string[] }>;

export type LocationId = keyof typeof LOCATIONS;

export function isLocation(v: string | null | undefined): v is LocationId {
  return !!v && Object.prototype.hasOwnProperty.call(LOCATIONS, v);
}

// One name per area, however agents typed it: listings say both
// "Talba" and "Talba Road" for the same street, which split it into
// two areas on the home page (2026-12-27). Canonical form wins in
// grouping, display and filter matching; stored data is untouched.
const AREA_ALIASES: Record<string, string> = {
  talba: "Talba Road",
  "talba road": "Talba Road",
};

export function canonicalArea(area: string | null | undefined): string | null {
  const a = area?.trim() || null;
  if (!a) return null;
  return AREA_ALIASES[a.toLowerCase()] ?? a;
}

// Older listings may have a known sub-area but no location tag. The area
// itself is location information, so it stands in for the missing tag
// (Talba Road etc. vanished from "Area in GK" without this, 2027-01-01).
export function locationForArea(area: string | null | undefined): LocationId | null {
  const a = canonicalArea(area)?.toLowerCase();
  if (!a) return null;
  for (const [id, loc] of Object.entries(LOCATIONS)) {
    if (loc.areas.some((x) => x.toLowerCase() === a)) return id as LocationId;
  }
  return null;
}

// Is this area just the main location's own name? "Gidan Kwano" is GK
// itself, not a sub-area of GK, so it never lists under "Area in GK".
// The main location an area name belongs to when the area is that
// location's own name ("Gidan Kwano" -> gk), so summaries merge.
export function mainLocationForName(area: string | null | undefined): LocationId | null {
  for (const id of Object.keys(LOCATIONS) as LocationId[]) {
    if (isLocationName(id, area)) return id;
  }
  return null;
}

export function isLocationName(location: LocationId, area: string | null | undefined): boolean {
  const a = canonicalArea(area)?.toLowerCase();
  if (!a) return false;
  const { label, full } = LOCATIONS[location];
  return [label, full, full.split("(")[0].trim()].some((n) => n.toLowerCase() === a);
}

// "Talba Road, GK". If the area is just the location's own name, say it once.
export function whereLabel(location: string | null | undefined, area: string | null | undefined): string | null {
  const a = canonicalArea(area);
  if (!isLocation(location)) return a;
  const { label, full } = LOCATIONS[location];
  if (!a || isLocationName(location, a)) return full;
  return `${a}, ${label}`;
}

export function placeLabel(l: { location?: string | null; area: string | null }): string | null {
  return whereLabel(l.location, l.area);
  }
