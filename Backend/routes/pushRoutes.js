import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { getPushKey, subscribe, unsubscribe, sendTest } from "../controllers/pushController.js";

const router = express.Router();

// Phone and laptop notifications (Web Push)
router.get("/key", getPushKey);
router.post("/subscribe", authMiddleware, subscribe);
router.post("/unsubscribe", authMiddleware, unsubscribe);
router.post("/test", authMiddleware, sendTest);

export default router;
