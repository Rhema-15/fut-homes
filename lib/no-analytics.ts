// Owner-exclusion for analytics (Rhema, 2026-12-28): his own visits
// were inflating the numbers. A persistent localStorage flag marks a
// browser as "do not count". It is set automatically when the admin
// panel loads (owner or sub-admin signed in), or manually by visiting
// any page with ?noanalytics=1 (for his phone, where he may never log
// into admin). ?noanalytics=0 clears it. Students never see this.
export const NO_ANALYTICS_KEY = "fh_no_analytics";

export function analyticsExcluded(): boolean {
  try {
    return window.localStorage.getItem(NO_ANALYTICS_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAnalyticsExcluded(excluded: boolean) {
  try {
    if (excluded) window.localStorage.setItem(NO_ANALYTICS_KEY, "1");
    else window.localStorage.removeItem(NO_ANALYTICS_KEY);
  } catch {
    // Private mode / storage blocked: counting continues, page unaffected.
  }
}

// Reads ?noanalytics=1|0 from the current URL, applies it to the flag,
// and returns whether this browser is excluded afterwards. Call before
// sending any analytics event so the activation visit itself is clean.
export function applyNoAnalyticsParam(): boolean {
  try {
    const value = new URLSearchParams(window.location.search).get("noanalytics");
    if (value === "1") setAnalyticsExcluded(true);
    else if (value === "0") setAnalyticsExcluded(false);
  } catch {
    // Ignore malformed URLs.
  }
  return analyticsExcluded();
}
