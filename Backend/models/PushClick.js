import mongoose from "mongoose";

// A tap on a notification, reported by the service worker. One row per notification per device
// (repeat taps are ignored), so click-through is counted in distinct devices.
const PushClickSchema = new mongoose.Schema(
  {
    dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: "PushDispatch", required: true },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: "PushSubscription" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

PushClickSchema.index({ dispatchId: 1, subscriptionId: 1 }, { unique: true });
PushClickSchema.index({ at: 1 }, { expireAfterSeconds: 400 * 86400 });

export default mongoose.model("PushClick", PushClickSchema);
