import mongoose from "mongoose";

// One browser on one device, for one signed-in student: whether PrepTrack is installed there as an
// app (PWA) and where its notification permission stands. The id is a random value the app keeps in
// that browser's storage (no fingerprinting). Several devices per student are expected; student
// counts always use distinct userIds.
const AnalyticsDeviceSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true }, // random id from the browser, or "legacy-sub-<id>" when recovered from an old push subscription
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    branch: String,
    batch: Number,
    role: String,
    isOwner: { type: Boolean, default: false },
    platform: { type: String, enum: ["android", "ios", "desktop", "other"], default: "other" },
    browser: { type: String, default: "Other" }, // family only, no version
    firstSeenAt: Date,
    lastSeenAt: Date,
    lastSyncAt: Date,
    // Installation evidence. confirmedAt: the browser fired `appinstalled` (a real install event).
    // firstStandaloneAt / lastStandaloneAt: the app was opened in standalone mode (inferred install).
    install: {
      confirmedAt: Date,
      firstStandaloneAt: Date,
      lastStandaloneAt: Date,
      firstDetectedAt: Date, // the earlier of the two above
      source: { type: String, enum: ["appinstalled", "standalone", "legacy-push-label"] },
    },
    // Notification state reported by this browser the last time it synced
    push: {
      permission: { type: String, enum: ["granted", "denied", "default", "unsupported", "unknown"], default: "unknown" },
      subscribed: Boolean, // pushManager.getSubscription() returned a subscription
      subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: "PushSubscription" },
      checkedAt: Date,
    },
    swRegistered: Boolean,
    legacy: { type: Boolean, default: false },
  },
  { versionKey: false }
);

AnalyticsDeviceSchema.index({ userId: 1, deviceId: 1 }, { unique: true });
AnalyticsDeviceSchema.index({ "install.firstDetectedAt": 1 });
AnalyticsDeviceSchema.index({ lastSeenAt: 1 });

export default mongoose.model("AnalyticsDevice", AnalyticsDeviceSchema);
