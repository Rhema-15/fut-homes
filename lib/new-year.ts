// New Year theme + discount presentation (Rhema, 2026-12-31).
// Active 31 Dec 2026 – 7 Jan 2027. Constant true: reading the current
// date in the site header breaks static prerendering (Next 16), so the
// 8 January revert run MUST flip this to false / remove the theme
// together with restoring prices.
export function newYearActive(): boolean {
  return true;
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
