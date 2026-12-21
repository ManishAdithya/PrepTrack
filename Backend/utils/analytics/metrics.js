// Request metrics: counts, status classes and a latency histogram per endpoint per hour.
// Requests are tallied in memory and written in one batch at most every FLUSH_MS (or when the
// buffer grows), so monitoring adds no database write per request. On Vercel an instance can be
// recycled before its buffer is written, so the totals are a lower bound.
import mongoose from "mongoose";
import MetricBucket from "../../models/MetricBucket.js";
import { recordError } from "./errors.js";
import { background } from "../background.js";
import { startTiming } from "../timing.js";

// Upper bounds (ms) of the latency buckets; one extra bucket holds anything slower
export const LATENCY_BOUNDS = [10, 25, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000];
const emptyHist = () => new Array(LATENCY_BOUNDS.length + 1).fill(0);

export const bucketIndex = (ms) => {
  const i = LATENCY_BOUNDS.findIndex((b) => ms <= b);
  return i === -1 ? LATENCY_BOUNDS.length : i;
};

// Estimate a percentile (0–100) from a histogram by linear interpolation inside the bucket.
// The overflow bucket reports `maxMs` (the slowest request actually seen). null for no data.
export function percentileFromHist(hist, p, maxMs = null) {
  const total = hist.reduce((t, n) => t + n, 0);
  if (!total) return null;
  const rank = (p / 100) * total;
  let cum = 0;
  for (let i = 0; i < hist.length; i++) {
    if (!hist[i]) continue;
    if (cum + hist[i] >= rank) {
      if (i === LATENCY_BOUNDS.length) return maxMs ?? LATENCY_BOUNDS.at(-1);
      const lo = i === 0 ? 0 : LATENCY_BOUNDS[i - 1];
      const hi = LATENCY_BOUNDS[i];
      const within = (rank - cum) / hist[i];
      const v = lo + (hi - lo) * within;
      return Math.round(maxMs != null ? Math.min(v, maxMs) : v);
    }
    cum += hist[i];
  }
  return maxMs ?? LATENCY_BOUNDS.at(-1);
}

export const mergeHist = (a, b) => a.map((n, i) => n + (b?.[i] || 0));

// "/api/upload/6751c0.../open" -> "/api/upload/:id/open" (ids, numbers and long tokens)
export function normalizePath(path) {
  return (
    String(path || "")
      .split("?")[0]
      .split("/")
      .map((seg) => (/^[a-f0-9]{24}$/i.test(seg) || /^\d+$/.test(seg) || /^[0-9a-f-]{32,36}$/i.test(seg) || seg.length > 40 ? ":id" : seg))
      .join("/")
      .replace(/\/+$/, "") || "/"
  );
}

// "GET /api/upload/:id/open" (the path with ids and numbers replaced). The path is used rather
// than Express's route template because the template is gone by the time the response finishes.
export function routeKey(req) {
  return `${req.method} ${normalizePath(req.originalUrl || req.url)}`.slice(0, 120);
}

const hourOf = (d = new Date()) => {
  const h = new Date(d);
  h.setUTCMinutes(0, 0, 0);
  return h;
};

// ---- in-memory buffer ----
const buffer = new Map(); // "hourISO|route" -> tallies
let lastFlush = Date.now();
let flushing = null;
const FLUSH_MS = 15000;
const MAX_KEYS = 60;
let dbConnectErrors = 0; // counted while the database is unreachable, written once it is back

export const noteDbConnectError = () => {
  dbConnectErrors++;
};

function tally(route, status, ms, { cold = false, dbMs = 0, authMs = 0 } = {}, at = new Date()) {
  const hour = hourOf(at);
  const key = `${hour.toISOString()}|${route}`;
  let t = buffer.get(key);
  if (!t) {
    t = { hour, route, count: 0, s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0, s401: 0, s403: 0, s404: 0, s429: 0, totalMs: 0, maxMs: 0, hist: emptyHist(), cold: 0, dbWaitMs: 0, authMs: 0, warmHist: emptyHist() };
    buffer.set(key, t);
  }
  t.count++;
  const cls = Math.floor(status / 100);
  if (cls === 2) t.s2xx++;
  else if (cls === 3) t.s3xx++;
  else if (cls === 4) t.s4xx++;
  else if (cls === 5) t.s5xx++;
  if (status === 401) t.s401++;
  if (status === 403) t.s403++;
  if (status === 404) t.s404++;
  if (status === 429) t.s429++;
  t.totalMs += ms;
  if (ms > t.maxMs) t.maxMs = ms;
  t.hist[bucketIndex(ms)]++;
  // requests that had to wait for a new instance to connect are kept apart from normal ones
  if (cold) t.cold++;
  else t.warmHist[bucketIndex(ms)]++;
  t.dbWaitMs += dbMs;
  t.authMs += authMs;
}

export async function flushMetrics({ force = false } = {}) {
  if (flushing) return flushing;
  if (!force && Date.now() - lastFlush < FLUSH_MS && buffer.size < MAX_KEYS && !dbConnectErrors) return;
  if (mongoose.connection.readyState !== 1) return;
  const rows = [...buffer.values()];
  buffer.clear();
  const connErrors = dbConnectErrors;
  dbConnectErrors = 0;
  lastFlush = Date.now();
  const ops = rows.map((t) => ({
    updateOne: {
      filter: { hour: t.hour, route: t.route },
      update: {
        $inc: {
          count: t.count, s2xx: t.s2xx, s3xx: t.s3xx, s4xx: t.s4xx, s5xx: t.s5xx,
          s401: t.s401, s403: t.s403, s404: t.s404, s429: t.s429, totalMs: Math.round(t.totalMs),
          cold: t.cold, dbWaitMs: Math.round(t.dbWaitMs), authMs: Math.round(t.authMs),
          ...Object.fromEntries(t.hist.map((n, i) => [`hist.${i}`, n]).filter(([, n]) => n)),
          ...Object.fromEntries(t.warmHist.map((n, i) => [`warmHist.${i}`, n]).filter(([, n]) => n)),
        },
        $max: { maxMs: Math.round(t.maxMs) },
      },
      upsert: true,
    },
  }));
  if (connErrors) {
    ops.push({ updateOne: { filter: { hour: hourOf(), route: "(database connection)" }, update: { $inc: { dbConnectErrors: connErrors } }, upsert: true } });
  }
  if (!ops.length) return;
  flushing = MetricBucket.bulkWrite(ops, { ordered: false })
    .catch((err) => console.warn("Metrics flush skipped:", err.message))
    .finally(() => (flushing = null));
  return flushing;
}

// Express middleware: times every /api request (except CORS preflights)
export function requestMetrics(req, res, next) {
  if (req.method === "OPTIONS") return next();
  const timing = startTiming(req, res);
  res.on("finish", () => {
    try {
      const ms = performance.now() - timing.start;
      const route = routeKey(req);
      tally(route, res.statusCode, ms, timing);
      if (res.statusCode >= 500) recordError({ component: route.includes("/push") ? "push" : "api", severity: "error", message: `HTTP ${res.statusCode} response`, route });
      background(flushMetrics());
    } catch {
      /* monitoring must never affect a request */
    }
  });
  next();
}

// For tests
export const _buffer = buffer;
