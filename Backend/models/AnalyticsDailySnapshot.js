import mongoose from "mongoose";

// One row per India-time day (collection analytics_daily_snapshots): the owner report as it stood
// when the evening snapshot ran, plus that day's full-day facts once the day is over.
//   status "provisional"  taken during the day (the evening run); day facts cover the day so far
//   status "final"        the day is over and its day facts were recomputed for the whole day
//   status "failed"       the last attempt failed (lastError); a later run retries
// source "cron" | "manual" | "backfill" | "recovered". Backfilled and recovered rows only hold day
// facts recomputed from stored records (sections stay null: nothing is reconstructed).
// A final snapshot is never overwritten, so the values recorded at the time are kept.
const AnalyticsDailySnapshotSchema = new mongoose.Schema(
  {
    schemaVersion: { type: Number, required: true },
    day: { type: String, required: true }, // "2026-12-09" (India time)
    status: { type: String, enum: ["pending", "provisional", "final", "failed"], default: "pending" },
    source: { type: String, enum: ["cron", "manual", "backfill", "recovered"], default: "cron" },
    generatedAt: Date,
    finalizedAt: Date,
    period: mongoose.Schema.Types.Mixed, // { startDay, endDay, timezone }
    classSize: Number,
    report: { type: mongoose.Schema.Types.Mixed, default: null }, // the compact owner report (sections)
    dayFacts: { type: mongoose.Schema.Types.Mixed, default: null }, // one day's figures (utils/reporting/dayFacts.js)
    dayFactsAt: Date,
    dataQuality: mongoose.Schema.Types.Mixed,
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: "" },
    lockUntil: { type: Date, default: null }, // a run holds the row until then (no two runs at once)
  },
  { timestamps: true, versionKey: false, collection: "analytics_daily_snapshots", minimize: false }
);

AnalyticsDailySnapshotSchema.index({ day: 1 }, { unique: true });

export default mongoose.model("AnalyticsDailySnapshot", AnalyticsDailySnapshotSchema);
