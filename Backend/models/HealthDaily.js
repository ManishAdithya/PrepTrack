import mongoose from "mongoose";

// Daily API totals, rolled up from MetricBucket by the daily cron so history outlives the 90-day
// hourly buckets. No expiry: one small row per day.
const HealthDailySchema = new mongoose.Schema(
  {
    day: { type: String, required: true, unique: true }, // India-time day
    count: Number,
    s4xx: Number,
    s5xx: Number,
    s401: Number,
    s403: Number,
    s429: Number,
    avgMs: Number,
    p50: Number,
    p95: Number,
    p99: Number,
    dbConnectErrors: Number,
  },
  { versionKey: false }
);

export default mongoose.model("HealthDaily", HealthDailySchema);
