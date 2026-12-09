// Read-only credentials for the external owner report, and the middleware that checks them.
//
// Tokens: "ptr_" + 32 random bytes (base64url), from crypto.randomBytes. Only sha256(token) is
// stored; the token is shown to the owner once. Lookup is by hash, confirmed with
// crypto.timingSafeEqual. A credential reads the report and nothing else: it is separate from owner
// sign-in and from JWT_SECRET, and the routes it opens only read.
import crypto from "node:crypto";
import ReportingCredential from "../../models/ReportingCredential.js";
import ReportingAccessLog from "../../models/ReportingAccessLog.js";
import { maskIp } from "../analytics/health.js";

export const TOKEN_PREFIX = "ptr_";
const TOKEN_RE = /^ptr_[A-Za-z0-9_-]{43}$/;
export const MAX_ACTIVE_CREDENTIALS = 3;
const num = (name, fallback) => (Number.isFinite(Number(process.env[name])) && process.env[name] ? Number(process.env[name]) : fallback);
export const limits = () => ({
  perHour: num("REPORTING_RATE_LIMIT_PER_HOUR", 120), // successful requests per credential per hour
  perMinute: num("REPORTING_RATE_LIMIT_PER_MINUTE", 20), // burst, per credential, per server instance
  failuresPer15Min: num("REPORTING_AUTH_FAILURES_PER_15_MIN", 20), // bad tokens per address
});

export const newToken = () => TOKEN_PREFIX + crypto.randomBytes(32).toString("base64url");
export const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
export const prefixOf = (token) => String(token).slice(0, 10);

export async function issueCredential({ name, expiresInDays, createdBy }) {
  const token = newToken();
  const days = Number(expiresInDays);
  const doc = await ReportingCredential.create({
    name: String(name || "External assistant").trim().slice(0, 60) || "External assistant",
    prefix: prefixOf(token),
    hash: hashToken(token),
    createdBy,
    expiresAt: Number.isFinite(days) && days > 0 ? new Date(Date.now() + Math.min(days, 730) * 86400000) : null,
  });
  return { token, credential: doc };
}

// The credential for a presented token, or null (unknown, revoked or expired)
export async function verifyToken(token, now = new Date()) {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return null;
  const hash = hashToken(token);
  const cred = await ReportingCredential.findOne({ hash }).lean();
  if (!cred) return null;
  if (!crypto.timingSafeEqual(Buffer.from(cred.hash, "hex"), Buffer.from(hash, "hex"))) return null;
  if (cred.revokedAt) return null;
  if (cred.expiresAt && cred.expiresAt <= now) return null;
  return cred;
}

// ---- rate limiting ----
const failures = new Map(); // masked ip -> { n, resetAt }
const bursts = new Map(); // credential id -> { n, resetAt }
const hit = (map, key, windowMs) => {
  const now = Date.now();
  const cur = map.get(key);
  if (!cur || cur.resetAt <= now) {
    map.set(key, { n: 1, resetAt: now + windowMs });
    if (map.size > 2000) for (const [k, v] of map) if (v.resetAt <= now) map.delete(k);
    return 1;
  }
  return ++cur.n;
};
const failedTooOften = (ip) => (failures.get(ip)?.resetAt > Date.now() ? failures.get(ip).n : 0) >= limits().failuresPer15Min;
export const _resetLimits = () => {
  failures.clear();
  bursts.clear();
};

const LOGGED_QUERY = ["period", "date", "from", "to", "days"];
const SECRET_QUERY = /^(token|access_token|api_key|apikey|key|auth|authorization|bearer|secret|credential)$/i;

// Express middleware for /api/analytics/owner-report/*
export function reportAuth(req, res, next) {
  const t0 = Date.now();
  const ip = maskIp(req.ip);
  res.set({ "Cache-Control": "no-store, max-age=0", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
  const log = (status, outcome, cred = null) =>
    ReportingAccessLog.create({
      at: new Date(),
      credentialId: cred?._id || null,
      credentialPrefix: cred?.prefix || "",
      endpoint: `${req.method} ${req.baseUrl}${req.path === "/" ? "" : req.path}`.slice(0, 120),
      query: Object.fromEntries(LOGGED_QUERY.filter((k) => typeof req.query[k] === "string").map((k) => [k, req.query[k].slice(0, 20)])),
      status,
      outcome,
      ms: Date.now() - t0,
      ip,
      userAgent: String(req.get("user-agent") || "").slice(0, 100),
    }).catch(() => {});
  const refuse = (status, outcome, body, cred = null) => {
    log(status, outcome, cred);
    return res.status(status).json(body);
  };

  // tokens belong in the Authorization header, never in the address
  if (Object.keys(req.query || {}).some((k) => SECRET_QUERY.test(k)))
    return refuse(400, "bad_request", { error: "token_in_url", message: "Send the token in the Authorization header (Bearer), never in the URL. Revoke a token that was put in a URL." });
  // HTTPS only in production (Vercel terminates TLS and sets X-Forwarded-Proto; trust proxy is on)
  if ((process.env.VERCEL || process.env.NODE_ENV === "production") && req.protocol !== "https")
    return refuse(403, "https_required", { error: "https_required", message: "Use HTTPS." });
  if (failedTooOften(ip)) {
    res.set("Retry-After", "900");
    return refuse(429, "rate_limited", { error: "rate_limited", message: "Too many failed attempts. Try again later." });
  }

  const header = req.get("authorization") || "";
  const m = /^Bearer\s+(\S+)$/i.exec(header);
  if (!m) {
    res.set("WWW-Authenticate", 'Bearer realm="preptrack-owner-report"');
    hit(failures, ip, 15 * 60000);
    return refuse(401, "unauthorized", { error: "unauthorized", message: "A reporting token is required (Authorization: Bearer <token>)." });
  }

  verifyToken(m[1])
    .then(async (cred) => {
      if (!cred) {
        hit(failures, ip, 15 * 60000);
        res.set("WWW-Authenticate", 'Bearer realm="preptrack-owner-report", error="invalid_token"');
        return refuse(401, "unauthorized", { error: "invalid_token", message: "The token is not valid, or it was revoked or has expired." });
      }
      const L = limits();
      const id = String(cred._id);
      const recent = await ReportingAccessLog.countDocuments({ credentialId: cred._id, outcome: "ok", at: { $gte: new Date(Date.now() - 3600000) } });
      if (recent >= L.perHour || hit(bursts, id, 60000) > L.perMinute) {
        res.set("Retry-After", recent >= L.perHour ? "3600" : "60");
        return refuse(429, "rate_limited", { error: "rate_limited", message: "Too many requests for this token. Try again later." }, cred);
      }
      req.reporting = { credential: { id: cred._id, prefix: cred.prefix, name: cred.name } };
      res.on("finish", () => {
        log(res.statusCode, res.statusCode < 400 ? "ok" : res.statusCode >= 500 ? "error" : "bad_request", cred);
        if (res.statusCode < 400) ReportingCredential.updateOne({ _id: cred._id }, { $set: { lastUsedAt: new Date() }, $inc: { useCount: 1 } }).catch(() => {});
      });
      next();
    })
    .catch((err) => {
      console.error("Owner report auth error:", err.message);
      if (!res.headersSent) res.status(500).json({ error: "server_error", message: "Server error" });
    });
}
