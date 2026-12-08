import API from "../api";

// PYQ Lens × PrepTrack (docs/PYQ_LENS.md). The launch instant is fixed:
// 25 January 2027, 12:00 AM India time = 24 January 2027, 18:30 UTC.
// The server decides what the card shows; this constant only drives the countdown display.
export const LAUNCH_AT = Date.UTC(2027, 0, 24, 18, 30, 0);

// Where "Contribute PYQs" goes: the existing Resources upload form, with PYQ already picked
export const contributeUrl = (semester) => `/resources?upload=1&type=pyq&src=pyq-lens${semester ? `&sem=${semester}` : ""}`;

// One genuine interaction for the owner analytics (fire-and-forget; never shown to the student)
export function trackPyqLens(event) {
  API.post("/pyq-lens/events", { event }).catch(() => {});
}

// The hint or the teaser counts as seen at most once per app session
export function trackImpressionOnce(event = "teaser_impression") {
  try {
    const key = `pyqlens:seen:${event}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    /* storage blocked: the server's daily cap still applies */
  }
  trackPyqLens(event);
}

// What the server says to show. The hint at the top of the dashboard and the card further down
// both ask, so one request is shared between them (for a few seconds); `fresh` asks again.
const cache = new Map();
export function getLensStatus(preview, { fresh = false } = {}) {
  const key = preview || "";
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < 10000) return hit.promise;
  const sent = Date.now();
  const promise = API.get(`/pyq-lens/status${preview ? `?preview=${encodeURIComponent(preview)}` : ""}`).then(({ data }) => {
    // server time minus device time, measured at the middle of the request
    const skew = Date.parse(data.serverNow) - (sent + Date.now()) / 2;
    return { ...data, skewMs: Number.isFinite(skew) && Math.abs(skew) > 2000 ? Math.round(skew) : 0 };
  });
  promise.catch(() => cache.delete(key));
  cache.set(key, { at: Date.now(), promise });
  return promise;
}

// Whole days, hours, minutes and seconds left, never negative
export function partsUntil(target, now) {
  const ms = Math.max(0, target - now);
  const s = Math.floor(ms / 1000);
  return { done: ms === 0, days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}
