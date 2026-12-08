import mongoose from "mongoose";

// A device (phone, laptop) that agreed to get PrepTrack notifications.
// One person can have several devices; a device belongs to whoever turned notifications on last.
const PushSubscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    endpoint: { type: String, required: true, unique: true },
    // The encryption keys. Removed when the subscription ends (they are useless after that).
    keys: {
      p256dh: String,
      auth: String,
    },
    // the class it belongs to, so a class announcement can find its devices directly
    branch: String,
    batch: Number,
    isOwner: { type: Boolean, default: false },
    device: String, // a short label from the browser, e.g. "Android · Chrome"

    // Analytics (added later; rows from before have none of these and count as active).
    // status: active, or why it stopped: "unsubscribed" (turned off by the student), "signed_out"
    // (the student logged out on that device), "expired" (the push service answered 404/410),
    // "revoked" (the browser reports the permission was blocked). Only active rows get notifications.
    status: { type: String, enum: ["active", "unsubscribed", "signed_out", "expired", "revoked"], default: "active" },
    firstSubscribedAt: Date, // when this device first subscribed (older rows: createdAt)
    lastVerifiedAt: Date, // the last time the browser confirmed the subscription still exists
    endedAt: Date,
    deviceId: String, // the analytics device (models/AnalyticsDevice.js) that last confirmed it
    failures: { type: Number, default: 0 }, // push service errors other than 404/410
    lastFailureAt: Date,
    lastFailureCode: Number,
  },
  { timestamps: true }
);

PushSubscriptionSchema.index({ branch: 1, batch: 1 });
PushSubscriptionSchema.index({ userId: 1 });
// Ended subscriptions are kept 180 days for the analytics, then removed. Active rows have no endedAt
// and never expire.
PushSubscriptionSchema.index({ endedAt: 1 }, { expireAfterSeconds: 180 * 86400 });

// Rows that may receive notifications (rows from before the status field existed have none)
export const ACTIVE_SUB = { status: { $nin: ["unsubscribed", "signed_out", "expired", "revoked"] } };

export default mongoose.model("PushSubscription", PushSubscriptionSchema);
