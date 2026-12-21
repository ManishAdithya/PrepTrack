import mongoose from "mongoose";

// API request metrics per endpoint per hour (UTC hour start): counts by status class, total and
// maximum duration, and a latency histogram (bounds in utils/analytics/metrics.js) for percentiles.
// Kept 90 days; older days survive as daily totals in HealthDaily.
const MetricBucketSchema = new mongoose.Schema(
  {
    hour: { type: Date, required: true },
    route: { type: String, required: true }, // "GET /api/upload/:id"
    count: { type: Number, default: 0 },
    s2xx: { type: Number, default: 0 },
    s3xx: { type: Number, default: 0 },
    s4xx: { type: Number, default: 0 },
    s5xx: { type: Number, default: 0 },
    s401: { type: Number, default: 0 },
    s403: { type: Number, default: 0 },
    s404: { type: Number, default: 0 },
    s429: { type: Number, default: 0 },
    totalMs: { type: Number, default: 0 },
    maxMs: { type: Number, default: 0 },
    hist: { type: [Number], default: undefined },
    // where the time went (recorded from Dec 2026): requests that waited for a new instance to
    // connect, the total wait and sign-in check, and the histogram of all the other requests
    cold: { type: Number, default: 0 },
    dbWaitMs: { type: Number, default: 0 },
    authMs: { type: Number, default: 0 },
    warmHist: { type: [Number], default: undefined },
    dbConnectErrors: { type: Number, default: 0 },
  },
  { versionKey: false }
);

MetricBucketSchema.index({ hour: 1, route: 1 }, { unique: true });
MetricBucketSchema.index({ hour: 1 }, { expireAfterSeconds: 90 * 86400, name: "ttl_hour" });

export default mongoose.model("MetricBucket", MetricBucketSchema);
