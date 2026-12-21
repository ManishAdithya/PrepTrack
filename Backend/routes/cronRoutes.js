import express from "express";
import { sendExamReminders } from "../utils/examReminders.js";
import { sendUploadDigest } from "../utils/uploadDigest.js";
import { runHealthCheck, rollupHealthDays } from "../controllers/ownerAnalyticsController.js";
import { ensureIndexes } from "../config/db.js";
import { runSnapshotJob, finalizeDays } from "../utils/reporting/snapshots.js";

const router = express.Router();

// Scheduled jobs, called by Vercel Cron once a day at about 6 pm India time (see vercel.json).
// Vercel sends "Authorization: Bearer <CRON_SECRET>", so only Vercel can run them;
// without CRON_SECRET set they refuse to run.
const fromCron = (req) => !!process.env.CRON_SECRET && req.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;

// GET /api/cron/daily — "Exam tomorrow" reminders, then the "new uploads today" summary
router.get("/daily", async (req, res) => {
  if (!fromCron(req)) return res.status(401).json({ message: "Not allowed" });
  const out = {};
  try {
    out.examReminders = await sendExamReminders();
  } catch (err) {
    console.error("Exam reminders error:", err);
    out.examReminders = { error: err.message };
  }
  try {
    out.uploadDigest = await sendUploadDigest();
  } catch (err) {
    console.error("Upload digest error:", err);
    out.uploadDigest = { error: err.message };
  }
  // independent health check (runs even when nobody uses the site) and daily API totals
  try {
    out.healthCheck = await runHealthCheck("cron");
    out.healthRollup = await rollupHealthDays();
  } catch (err) {
    console.error("Cron health check error:", err);
    out.healthCheck = { error: err.message };
  }
  // indexes added by a new version (production doesn't create them on connect, see config/db.js)
  out.indexes = await ensureIndexes();
  // finish the previous days' analytics snapshots (a retry in case the evening run missed)
  try {
    out.snapshots = await finalizeDays();
  } catch (err) {
    console.error("Cron snapshot finalize error:", err);
    out.snapshots = { error: err.message };
  }
  res.json(out);
});

// GET /api/cron/snapshot — the evening analytics snapshot (about 10 PM India time, see vercel.json):
// finalises the last few days, then stores today's provisional snapshot. Safe to run twice.
router.get("/snapshot", async (req, res) => {
  if (!fromCron(req)) return res.status(401).json({ message: "Not allowed" });
  try {
    res.json(await runSnapshotJob({ source: "cron" }));
  } catch (err) {
    console.error("Cron snapshot error:", err);
    res.status(500).json({ error: "snapshot failed" });
  }
});

export default router;
