// Owner dashboard → External Analytics Integration (owner sign-in only; see routes/ownerRoutes.js).
// Credentials are created, rotated and revoked here, never with a reporting token. A new token is
// returned once and never again; afterwards only its prefix is shown.
import mongoose from "mongoose";
import ReportingCredential from "../models/ReportingCredential.js";
import ReportingAccessLog from "../models/ReportingAccessLog.js";
import AnalyticsDailySnapshot from "../models/AnalyticsDailySnapshot.js";
import { issueCredential, MAX_ACTIVE_CREDENTIALS, limits } from "../utils/reporting/auth.js";
import { runSnapshotJob, backfillSnapshots, nextSnapshotWindow, SNAPSHOT_CRON } from "../utils/reporting/snapshots.js";
import { reportFor, history } from "../utils/reporting/queries.js";
import { vercelConfigured } from "../utils/reporting/vercel.js";
import { DAY_FACT_KEYS } from "../utils/reporting/dayFacts.js";
import { openApiSpec } from "../utils/reporting/openapi.js";

const fail = (res, where) => (err) => {
  console.error(`Reporting (${where}):`, err.message);
  res.status(500).json({ message: "Something went wrong. Try again." });
};

const publicCred = (c, now = new Date()) => ({
  id: c._id,
  name: c.name,
  prefix: c.prefix,
  createdAt: c.createdAt,
  expiresAt: c.expiresAt,
  revokedAt: c.revokedAt,
  revokedReason: c.revokedReason || "",
  lastUsedAt: c.lastUsedAt,
  useCount: c.useCount || 0,
  state: c.revokedAt ? "revoked" : c.expiresAt && c.expiresAt <= now ? "expired" : "active",
});

const endpointOf = (req) => {
  const host = req.get("x-forwarded-host") || req.get("host");
  return `${req.protocol}://${host}/api/analytics/owner-report`;
};

// GET /api/owner/reporting
export const getIntegration = async (req, res) => {
  try {
    const now = new Date();
    const [creds, logs, lastOk, lastSnap, lastGood, count, byStatus] = await Promise.all([
      ReportingCredential.find({}).sort({ createdAt: -1 }).limit(20).lean(),
      ReportingAccessLog.find({}).sort({ at: -1 }).limit(25).lean(),
      ReportingAccessLog.findOne({ outcome: "ok" }).sort({ at: -1 }).lean(),
      AnalyticsDailySnapshot.findOne({}, { day: 1, status: 1, source: 1, generatedAt: 1, finalizedAt: 1, lastError: 1, attempts: 1 }).sort({ day: -1 }).lean(),
      AnalyticsDailySnapshot.findOne({ report: { $ne: null } }, { day: 1, status: 1, generatedAt: 1 }).sort({ day: -1 }).lean(),
      AnalyticsDailySnapshot.estimatedDocumentCount(),
      AnalyticsDailySnapshot.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);
    const active = creds.filter((c) => !c.revokedAt && !(c.expiresAt && c.expiresAt <= now));
    const next = nextSnapshotWindow(now);
    res.json({
      generatedAt: now,
      status: active.length ? (lastOk ? "connected" : "ready") : "no_credential",
      endpoint: endpointOf(req),
      mcpEndpoint: `${endpointOf(req)}/mcp`,
      credentials: creds.map((c) => publicCred(c, now)),
      maxActiveCredentials: MAX_ACTIVE_CREDENTIALS,
      limits: limits(),
      lastExternalRequest: lastOk ? { at: lastOk.at, endpoint: lastOk.endpoint, credentialPrefix: lastOk.credentialPrefix } : null,
      snapshots: {
        count,
        byStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.n])),
        last: lastSnap ? { day: lastSnap.day, status: lastSnap.status, source: lastSnap.source, generatedAt: lastSnap.generatedAt, finalizedAt: lastSnap.finalizedAt, lastError: lastSnap.lastError || "", attempts: lastSnap.attempts } : null,
        lastWithReport: lastGood ? { day: lastGood.day, status: lastGood.status, generatedAt: lastGood.generatedAt } : null,
        next: { earliest: next.earliest, latest: next.latest, schedule: SNAPSHOT_CRON.schedule, note: SNAPSHOT_CRON.note },
        cronSecretSet: !!process.env.CRON_SECRET,
      },
      vercel: { configured: vercelConfigured(), note: vercelConfigured() ? "Reads Vercel Web Analytics through Vercel's official API." : "Not configured: set WEB_ANALYTICS_TOKEN and WEB_ANALYTICS_PROJECT_ID on the server." },
      accessLog: logs.map((l) => ({ at: l.at, endpoint: l.endpoint, status: l.status, outcome: l.outcome, ms: l.ms, credentialPrefix: l.credentialPrefix, ip: l.ip, query: l.query })),
    });
  } catch (err) {
    fail(res, "status")(err);
  }
};

// POST /api/owner/reporting/credentials { name?, expiresInDays? } -> { token } once
export const createCredential = async (req, res) => {
  try {
    const now = new Date();
    const active = await ReportingCredential.countDocuments({ revokedAt: null, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] });
    if (active >= MAX_ACTIVE_CREDENTIALS) return res.status(400).json({ message: `At most ${MAX_ACTIVE_CREDENTIALS} active credentials. Revoke one first.` });
    const { token, credential } = await issueCredential({ name: req.body?.name, expiresInDays: req.body?.expiresInDays, createdBy: req.user.id });
    res.status(201).json({ token, credential: publicCred(credential.toObject()), note: "Copy this token now. It is shown only once." });
  } catch (err) {
    fail(res, "create")(err);
  }
};

// POST /api/owner/reporting/credentials/:id/rotate -> a new token; the old one stops working at once
export const rotateCredential = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Credential not found" });
    const old = await ReportingCredential.findOne({ _id: req.params.id, revokedAt: null });
    if (!old) return res.status(404).json({ message: "Credential not found or already revoked" });
    const days = old.expiresAt ? Math.max(1, Math.round((old.expiresAt - old.createdAt) / 86400000)) : null;
    const { token, credential } = await issueCredential({ name: old.name, expiresInDays: days, createdBy: req.user.id });
    old.revokedAt = new Date();
    old.revokedReason = "rotated";
    old.replacedBy = credential._id;
    await old.save();
    res.status(201).json({ token, credential: publicCred(credential.toObject()), replaced: old.prefix, note: "Copy this token now. It is shown only once. The old token no longer works." });
  } catch (err) {
    fail(res, "rotate")(err);
  }
};

// DELETE /api/owner/reporting/credentials/:id
export const revokeCredential = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Credential not found" });
    const c = await ReportingCredential.findOneAndUpdate({ _id: req.params.id, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: "revoked" } }, { new: true }).lean();
    if (!c) return res.status(404).json({ message: "Credential not found or already revoked" });
    res.json({ credential: publicCred(c) });
  } catch (err) {
    fail(res, "revoke")(err);
  }
};

// POST /api/owner/reporting/snapshot — "Generate snapshot now"
export const snapshotNow = async (req, res) => {
  try {
    res.json(await runSnapshotJob({ source: "manual" }));
  } catch (err) {
    fail(res, "snapshot")(err);
  }
};

// POST /api/owner/reporting/backfill — day facts for days since the launch that have no snapshot
export const backfillNow = async (req, res) => {
  try {
    res.json(await backfillSnapshots());
  } catch (err) {
    fail(res, "backfill")(err);
  }
};

// GET /api/owner/reporting/report.json?period= — the same report the external API returns
export const downloadReport = async (req, res) => {
  try {
    const out = await reportFor(req.query || {});
    res.set("Cache-Control", "no-store");
    if (out.status === 200) res.set("Content-Disposition", `attachment; filename="preptrack-owner-report-${out.body.metadata.window.end_day}.json"`);
    res.status(out.status).json(out.body);
  } catch (err) {
    fail(res, "report")(err);
  }
};

// GET /api/owner/reporting/history.csv?days=
const csvCell = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export const downloadHistoryCsv = async (req, res) => {
  try {
    const out = await history({ days: req.query.days ?? "90" });
    if (out.status !== 200) return res.status(out.status).json(out.body);
    const heads = ["day", "snapshot_status", "snapshot_source", "facts_source", "complete_day", "lower_bound", ...DAY_FACT_KEYS, "registered_students", "class_adoption_pct", "dau", "wau", "mau"];
    const lines = [heads.join(",")];
    for (const d of out.body.days) {
      lines.push(
        [d.day, d.snapshot.status, d.snapshot.source || "", d.facts_source, d.complete_day, d.lower_bound, ...DAY_FACT_KEYS.map((k) => d.facts[k]), d.headline?.registered_students, d.headline?.class_adoption_pct, d.headline?.dau, d.headline?.wau, d.headline?.mau]
          .map(csvCell)
          .join(",")
      );
    }
    res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="preptrack-history-${out.body.metadata.window.end_day}.csv"`, "Cache-Control": "no-store" });
    res.send(lines.join("\n"));
  } catch (err) {
    fail(res, "history csv")(err);
  }
};

// GET /api/owner/reporting/openapi.json
export const getOpenApi = (req, res) => {
  const origin = endpointOf(req).replace(/\/api\/analytics\/owner-report$/, "");
  res.json(openApiSpec(origin));
};
