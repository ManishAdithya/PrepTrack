import "./config/env.js"; // must stay first: loads .env.local / .env before other modules read them
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import { LOCAL_STORAGE_DIR } from "./controllers/uploadController.js";

import authRoutes from "./routes/authRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import leaderboardRoutes from "./routes/leaderboardRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import discussionRoutes from "./routes/discussionRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import examRoutes from "./routes/examRoutes.js";
import ownerRoutes from "./routes/ownerRoutes.js";
import subjectRoutes from "./routes/subjectRoutes.js";
import feedbackRoutes from "./routes/feedbackRoutes.js";
import pushRoutes from "./routes/pushRoutes.js";
import cronRoutes from "./routes/cronRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import pyqLensRoutes from "./routes/pyqLensRoutes.js";
import ownerReportRoutes from "./routes/ownerReportRoutes.js";
import { requestMetrics } from "./utils/analytics/metrics.js";
import { captureConsoleErrors, recordError } from "./utils/analytics/errors.js";
import { markBooted } from "./utils/timing.js";
import { getPublicRules } from "./controllers/authController.js";
import { getPushKey } from "./controllers/pushController.js";

// sanitised server errors also go to the owner's Technical health log
captureConsoleErrors();

const app = express();

// On Vercel the client's address arrives in X-Forwarded-For (used by the sign-in security log)
if (process.env.VERCEL) app.set("trust proxy", 1);

// CORS: allow the frontend on any local port (Vite moves to 3001, 3002... if 3000 is busy),
// plus FRONTEND_URL from .env for a deployed frontend.
const isAllowedOrigin = (origin) =>
  !origin ||
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
  origin === process.env.FRONTEND_URL;

app.use(cors({ origin: (origin, cb) => cb(null, isAllowedOrigin(origin)), credentials: true }));

// Quick check that the API is up (doesn't touch the database). The sign-in page calls it to wake a
// sleeping instance; it sits above the metrics so these calls don't flatter the response times.
app.get("/api/health", (req, res) => res.set("Cache-Control", "no-store").json({ ok: true }));

// request counts, errors and response times for the owner's Technical health view
app.use("/api", requestMetrics);

// Answers belong to one signed-in student: no shared cache may keep them, and a browser must check
// back every time. (Without this header Vercel labels them "public".) Routes can set their own.
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "private, no-cache");
  res.vary("Authorization");
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Public settings read from the environment, the same for everyone: no database needed, and Vercel's
// edge may keep them. Settings only change with a deploy, which empties that cache.
const publicSetting = (req, res, next) => {
  res.set("Cache-Control", "public, max-age=0, s-maxage=3600");
  next();
};
app.get("/api/auth/rules", publicSetting, getPublicRules);
app.get("/api/push/key", publicSetting, getPushKey);

// Make sure the database is connected before any route runs (needed on Vercel,
// where the function can start cold for a request)
app.use(async (req, res, next) => {
  const t0 = performance.now();
  const waiting = mongoose.connection.readyState !== 1;
  try {
    await connectDB();
    if (waiting && req.timing) {
      req.timing.cold = true;
      req.timing.dbMs = performance.now() - t0;
    }
    next();
  } catch {
    res.status(503).json({ message: "Database unavailable, please try again in a moment." });
  }
});

app.use("/api/users", userRoutes);

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/notification", notificationRoutes);
app.use("/api/discussions", discussionRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/owner", ownerRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/push", pushRoutes);
app.use("/api/cron", cronRoutes);
// read-only owner report for an authorised external assistant (reporting token, not a sign-in)
app.use("/api/analytics/owner-report", ownerReportRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/pyq-lens", pyqLensRoutes);

// Anything a route didn't catch: log it (sanitised) and answer with a plain 500
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  recordError({ component: "api", severity: err.status && err.status < 500 ? "warning" : "error", message: err, route: `${req.method} ${req.baseUrl || ""}${req.route?.path || ""}` });
  if (res.headersSent) return;
  res.status(err.status && err.status < 500 ? err.status : 500).json({ message: err.status && err.status < 500 ? "Bad request" : "Server error" });
});

// Uploaded files, when stored on this computer (local development without Vercel Blob)
app.use("/files", express.static(LOCAL_STORAGE_DIR));

// On Vercel this file is the "api" service's entrypoint (see vercel.json at the repo root):
// Vercel runs the exported app as a function and keeps the /api/... paths unchanged.
// Everywhere else it runs as a normal server.
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  connectDB().catch(() => process.exit(1));
} else if (process.env.MONGO_URI) {
  // start connecting while the instance is still waking up, not when the first request asks for data
  connectDB().catch(() => {}); // already logged; the next request tries again
}
markBooted();

export default app;
