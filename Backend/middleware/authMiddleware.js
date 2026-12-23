import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { batchFromRoll } from "../config/community.js";
import { trackActivity } from "../utils/activity.js";

// Never sent to the browser
export const PRIVATE_FIELDS = "-password -failedLogins -lockedUntil";

const FIELDS = "name displayName role branch batch rollNumber isOwner";
// Opening the app sends several reads at once, all by the same student: those share one lookup.
// Nothing is kept once it answers, and requests that change something always do their own,
// so a removed CR still loses access at once.
const inFlight = new Map();
function loadUser(id, share) {
  const read = () => User.findById(id).select(FIELDS).lean().exec();
  if (!share) return read();
  const key = String(id);
  let p = inFlight.get(key);
  if (!p) {
    p = read().finally(() => inFlight.delete(key));
    inFlight.set(key, p);
  }
  return p;
}

// For GET /auth/me, which answers with the account itself: the same check reads the whole account
// (never the password or lock fields) and leaves it in req.account, so it isn't read twice.
const loadAccount = (id) => User.findById(id).select(PRIVATE_FIELDS).exec();

// Verifies the token, then loads role/branch/batch from the database (not the token),
// so a removed CR loses access at once and every route can trust req.user's scope.
const authenticate = (withAccount) => async (req, res, next) => {
  const token = req.header("Authorization")?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ message: "Access Denied" });

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid Token" });
  }

  const t0 = performance.now();
  try {
    const account = withAccount ? await loadAccount(decoded.id) : null;
    const found = withAccount ? account?.toObject() : await loadUser(decoded.id, req.method === "GET");
    const user = found && { ...found };
    if (req.timing) req.timing.authMs = performance.now() - t0;
    if (!user) return res.status(401).json({ message: "Account not found" });

    // Accounts created before batches existed get theirs from the roll number
    if (!user.batch) {
      user.batch = batchFromRoll(user.rollNumber);
      if (user.batch) await User.updateOne({ _id: user._id }, { $set: { batch: user.batch } });
      if (user.batch && account) account.batch = user.batch;
    }
    if (!user.branch || !user.batch) {
      return res.status(403).json({ message: "Your roll number doesn't show a branch and batch. Contact your CR." });
    }

    req.user = {
      id: String(user._id),
      // everything a student posts uses their display name
      name: user.displayName || user.name,
      fullName: user.name,
      hasDisplayName: !!user.displayName,
      role: user.role,
      branch: user.branch,
      batch: user.batch,
      isOwner: !!user.isOwner,
    };
    if (account) req.account = account;
    // counts the student as active today (and what they did), so returning visits are seen too
    trackActivity(req, res);
    next();
  } catch (err) {
    console.error("Auth Middleware Error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

export const authMiddleware = authenticate(false);
export const authWithAccount = authenticate(true);
