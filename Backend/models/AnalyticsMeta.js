import mongoose from "mongoose";

// Small bookkeeping rows for analytics, e.g. when historical data was last recovered (backfill).
const AnalyticsMetaSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: mongoose.Schema.Types.Mixed,
    at: Date,
  },
  { versionKey: false }
);

export default mongoose.model("AnalyticsMeta", AnalyticsMetaSchema);
