import express from "express";
import { getOverview } from "../controllers/ownerController.js";
import { listFeedback, updateFeedback } from "../controllers/feedbackController.js";
import { listOwnerAnnouncements, createOwnerAnnouncement, deleteOwnerAnnouncement } from "../controllers/ownerAnnouncementController.js";
import { getSummary, getAdoption, getRetention, getHealth, runBackfill } from "../controllers/ownerAnalyticsController.js";
import { getOwnerPyqLens, updateOwnerPyqLens } from "../controllers/pyqLensController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { ownerOnly } from "../middleware/roleMiddleware.js";

const router = express.Router();

// Owner dashboard (platform-wide totals) — owner accounts only
router.get("/overview", authMiddleware, ownerOnly, getOverview);

// Feedback inbox: issues / improvements / comments sent from the app
router.get("/feedback", authMiddleware, ownerOnly, listFeedback);
router.put("/feedback/:id", authMiddleware, ownerOnly, updateFeedback);

// Owner announcements: pinned on every student's dashboard until they tap "Got it"
router.get("/announcements", authMiddleware, ownerOnly, listOwnerAnnouncements);
router.post("/announcements", authMiddleware, ownerOnly, createOwnerAnnouncement);
router.delete("/announcements/:id", authMiddleware, ownerOnly, deleteOwnerAnnouncement);

// Analytics: PWA + notifications, retention, technical health (owner accounts only, 404 for everyone else)
router.get("/analytics/summary", authMiddleware, ownerOnly, getSummary);
router.get("/analytics/adoption", authMiddleware, ownerOnly, getAdoption);
router.get("/analytics/retention", authMiddleware, ownerOnly, getRetention);
router.get("/analytics/health", authMiddleware, ownerOnly, getHealth);
router.post("/analytics/backfill", authMiddleware, ownerOnly, runBackfill);

// PYQ Lens × PrepTrack: release switch, teaser video and the teaser's numbers
router.get("/pyq-lens", authMiddleware, ownerOnly, getOwnerPyqLens);
router.put("/pyq-lens", authMiddleware, ownerOnly, updateOwnerPyqLens);

export default router;
