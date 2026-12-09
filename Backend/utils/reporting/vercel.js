// Vercel Web Analytics, read through Vercel's public Web Analytics API (GET
// https://api.vercel.com/v1/query/web-analytics/visits/{count,aggregate}; public since May 2026).
// Server-side only. Off unless WEB_ANALYTICS_TOKEN and WEB_ANALYTICS_PROJECT_ID are set; when off,
// or when Vercel refuses or times out, every Vercel metric is reported as unavailable, never as 0.
//
//   WEB_ANALYTICS_TOKEN       a Vercel access token that can read the project (never sent to browsers)
//   WEB_ANALYTICS_PROJECT_ID  the project id (prj_...) or name
//   WEB_ANALYTICS_TEAM_ID     only for projects owned by a team
//
// Limits worth knowing: the API reports page views and visitors (no bounce rate), groups days by
// UTC (not India time), counts production traffic only by default, and on the Hobby plan only the
// last month can be queried.
import { istDay, addDays } from "../analytics/time.js";

const API = "https://api.vercel.com/v1/query/web-analytics/visits";
const TIMEOUT_MS = 6000;
const CACHE_MS = 10 * 60000;
let cache = null; // { at, key, value }

export const vercelConfigured = () => !!(process.env.WEB_ANALYTICS_TOKEN && process.env.WEB_ANALYTICS_PROJECT_ID);

async function query(kind, params, fetchImpl) {
  const url = new URL(`${API}/${kind}`);
  url.searchParams.set("projectId", process.env.WEB_ANALYTICS_PROJECT_ID);
  if (process.env.WEB_ANALYTICS_TEAM_ID) url.searchParams.set("teamId", process.env.WEB_ANALYTICS_TEAM_ID);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${process.env.WEB_ANALYTICS_TOKEN}` }, signal: ctrl.signal });
    if (!res.ok) {
      const err = new Error(`Vercel answered ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Search, social, direct, internal or other, from the referring host name
export function referrerCategory(host, ownHost = "") {
  const h = String(host || "").toLowerCase();
  if (!h) return "direct";
  if (ownHost && (h === ownHost || h.endsWith(`.${ownHost}`))) return "internal";
  if (/(^|\.)(google|bing|duckduckgo|yahoo|yandex|baidu|ecosia|brave)\./.test(h)) return "search";
  if (/(whatsapp|wa\.me|instagram|facebook|fb\.|t\.co|twitter|x\.com|linkedin|reddit|telegram|t\.me|snapchat|youtube|discord)/.test(h)) return "social";
  if (/(classroom\.google|moodle|teams\.microsoft|aums|amrita)/.test(h)) return "education";
  return "other";
}

const unavailable = (reason, extra = {}) => ({ status: "unavailable", reason, ...extra });

// Everything the report shows from Vercel, cached for 10 minutes per server instance
export async function vercelAnalytics({ now = new Date(), fetchImpl = globalThis.fetch } = {}) {
  if (!vercelConfigured())
    return unavailable("Not configured: set WEB_ANALYTICS_TOKEN and WEB_ANALYTICS_PROJECT_ID on the server to read Vercel Web Analytics through Vercel's official API.", { configured: false });
  const today = istDay(now);
  const key = today;
  if (cache && cache.key === key && now - cache.at < CACHE_MS) return { ...cache.value, cached: true };

  const since30 = addDays(today, -29);
  const since7 = addDays(today, -6);
  const ownHost = (() => {
    try {
      return new URL(process.env.FRONTEND_URL || "").hostname;
    } catch {
      return "";
    }
  })();
  try {
    const [daily, c1, c7, c30, pages, refs, devices, browsers] = await Promise.all([
      query("aggregate", { since: since30, until: today, by: "day", limit: 100 }, fetchImpl),
      query("count", { since: today, until: today }, fetchImpl),
      query("count", { since: since7, until: today }, fetchImpl),
      query("count", { since: since30, until: today }, fetchImpl),
      query("aggregate", { since: since30, until: today, by: "requestPath", limit: 10 }, fetchImpl),
      query("aggregate", { since: since30, until: today, by: "referrerHostname", limit: 50 }, fetchImpl),
      query("aggregate", { since: since30, until: today, by: "deviceType", limit: 10 }, fetchImpl),
      query("aggregate", { since: since30, until: today, by: "browserName", limit: 10 }, fetchImpl),
    ]);
    const window = (c) => {
      const pv = c?.data?.pageviews ?? null;
      const v = c?.data?.visitors ?? null;
      return { visitors: v, page_views: pv, page_views_per_visitor: v ? Math.round((pv / v) * 100) / 100 : null };
    };
    const refCats = {};
    for (const r of refs?.data || []) {
      const cat = referrerCategory(r.referrerHostname, ownHost);
      refCats[cat] = (refCats[cat] || 0) + (r.pageviews || 0);
    }
    const value = {
      status: "available",
      configured: true,
      source: "Vercel Web Analytics API (official, public)",
      fetched_at: now.toISOString(),
      day_boundaries: "UTC (Vercel groups days in UTC, not India time)",
      environment: "production",
      today: window(c1),
      last_7_days: window(c7),
      last_30_days: window(c30),
      bounce_rate: { value: null, status: "unavailable", reason: "Vercel's Web Analytics API does not report bounce rate." },
      daily: (daily?.data || []).map((d) => ({ day: String(d.timestamp || "").slice(0, 10), visitors: d.visitors ?? null, page_views: d.pageviews ?? null })),
      top_pages: (pages?.data || []).map((p) => ({ path: p.requestPath, page_views: p.pageviews ?? null, visitors: p.visitors ?? null })),
      referrer_categories: refCats,
      devices: Object.fromEntries((devices?.data || []).map((d) => [d.deviceType || "unknown", d.visitors ?? null])),
      browsers: Object.fromEntries((browsers?.data || []).map((d) => [d.browserName || "unknown", d.visitors ?? null])),
      notes: [
        "Visitors over 7 and 30 days are Vercel's own unique counts for the whole window, not sums of daily visitors.",
        "Device and browser figures are visitors in the last 30 days; referrer categories are page views in the last 30 days.",
        "Vercel figures are separate from PrepTrack's own figures (signed-in students) and are not comparable one to one.",
      ],
    };
    cache = { at: now, key, value };
    return value;
  } catch (err) {
    const why = err.name === "AbortError" ? "Vercel did not answer in time" : err.status === 401 || err.status === 403 ? "Vercel refused the token (check that it can read this project's Web Analytics)" : err.status === 429 ? "Vercel rate limit reached" : "Couldn't read Vercel Web Analytics";
    console.warn("Vercel analytics:", err.status || err.name);
    return unavailable(why, { configured: true, http_status: err.status || null });
  }
}

export const _resetVercelCache = () => (cache = null);
