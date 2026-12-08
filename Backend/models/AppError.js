import mongoose from "mongoose";

// Recent application errors (server, database, push, service worker and browser), sanitised before
// they are stored (utils/analytics/errors.js). Repeats of one error on one day share a row.
// Kept 30 days.
const AppErrorSchema = new mongoose.Schema(
  {
    fingerprint: { type: String, required: true },
    day: { type: String, required: true }, // India-time day
    component: { type: String, enum: ["api", "db", "auth", "push", "sw", "frontend", "cron"], default: "api" },
    severity: { type: String, enum: ["warning", "error", "critical"], default: "error" },
    message: String,
    route: String,
    code: String,
    count: { type: Number, default: 0 },
    firstAt: Date,
    lastAt: Date,
  },
  { versionKey: false }
);

AppErrorSchema.index({ fingerprint: 1, day: 1 }, { unique: true });
AppErrorSchema.index({ lastAt: -1 });
AppErrorSchema.index({ firstAt: 1 }, { expireAfterSeconds: 30 * 86400 });

export default mongoose.model("AppError", AppErrorSchema);
