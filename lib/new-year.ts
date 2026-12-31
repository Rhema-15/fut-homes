// New Year theme + discount presentation (Rhema, 2026-12-31).
// Active 31 Dec 2026 – 7 Jan 2027 (Africa/Lagos), then switches itself
// off on 8 January together with the scheduled price revert, so the
// theme can never outlive the discount if a revert run is missed.
export function newYearActive(now = new Date()): boolean {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return day >= "2026-12-31" && day <= "2027-01-07";
}

// Was-price only when the listing's public fees note records it
// (e.g. "New Year discount till 7 January — was ₦190,000").
// Never derive a was-price from markup guesses: a wrong crossed-out
// price is a false claim to students.
export function wasPrice(price: number, feesNote: string | null): number | null {
  if (!feesNote || !/new year/i.test(feesNote)) return null;
  const m = feesNote.match(/(?:was|original(?:ly)?|normal price|before)[^\d]*([\d][\d,]*)/i);
  if (!m) return null;
  const was = Number(m[1].replace(/,/g, ""));
  return was > price && was <= price + 30000 ? was : null;
}
