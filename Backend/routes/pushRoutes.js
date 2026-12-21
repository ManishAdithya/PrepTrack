import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { recordClick } from "../controllers/analyticsController.js";
import { subscribe, unsubscribe, sendTest } from "../controllers/pushController.js";

const router = express.Router();

// Phone and laptop notifications (Web Push)
// GET /key is in server.js: it needs no database
router.post("/subscribe", authMiddleware, subscribe);
router.post("/unsubscribe", authMiddleware, unsubscribe);
router.post("/test", authMiddleware, sendTest);
// a tap on a notification, reported by the service worker (no sign-in; counted once per device)
router.post("/click", recordClick);

export default router;
