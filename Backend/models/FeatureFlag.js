import mongoose from "mongoose";

// A feature the owner switches on from the owner dashboard (server-side, so the app's clock
// or a modified client can never unlock it). One document per feature, e.g. key "pyq-lens".
const ChangeSchema = new mongoose.Schema(
  {
    at: Date,
    by: String, // owner's name
    changes: mongoose.Schema.Types.Mixed, // { released: [false, true], ... }
  },
  { _id: false }
);

const FeatureFlagSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    // students get the live feature only when this is on AND the launch time has passed
    released: { type: Boolean, default: false },
    // show the teaser card on the student dashboard at all
    teaserVisible: { type: Boolean, default: true },
    // false: only a small "reveal coming soon" hint; true: the full teaser (countdown, what to expect…)
    teaserRevealed: { type: Boolean, default: false },
    videoUrl: { type: String, default: "" }, // "" = the built-in default
    posterUrl: { type: String, default: "" },
    videoDisabled: { type: Boolean, default: false }, // show the placeholder instead of a video
    releasedAt: { type: Date, default: null },
    updatedBy: { type: String, default: "" },
    history: { type: [ChangeSchema], default: [] }, // newest last, capped at 30
  },
  { timestamps: true }
);

export default mongoose.model("FeatureFlag", FeatureFlagSchema);
