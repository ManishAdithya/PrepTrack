import mongoose from "mongoose";

// A device (phone, laptop) that agreed to get PrepTrack notifications.
// One person can have several devices; a device belongs to whoever turned notifications on last.
const PushSubscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    // the class it belongs to, so a class announcement can find its devices directly
    branch: String,
    batch: Number,
    isOwner: { type: Boolean, default: false },
    device: String, // a short label from the browser, e.g. "Android · Chrome"
  },
  { timestamps: true }
);

PushSubscriptionSchema.index({ branch: 1, batch: 1 });
PushSubscriptionSchema.index({ userId: 1 });

export default mongoose.model("PushSubscription", PushSubscriptionSchema);
