import mongoose from "mongoose";

// Results of health checks. "cron" checks are run by the daily Vercel Cron job (independent of
// anyone using the site); "dashboard" checks run when the owner opens Technical health.
// One check a day is not uptime monitoring: it only shows the service was reachable at that moment.
const HealthCheckSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    source: { type: String, enum: ["cron", "dashboard"], required: true },
    ok: Boolean,
    dbOk: Boolean,
    dbLatencyMs: Number,
    pushConfigured: Boolean,
    note: String,
  },
  { versionKey: false }
);

HealthCheckSchema.index({ source: 1, at: -1 });
HealthCheckSchema.index({ at: 1 }, { expireAfterSeconds: 400 * 86400 });

export default mongoose.model("HealthCheck", HealthCheckSchema);
