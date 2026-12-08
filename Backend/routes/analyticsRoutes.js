import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { syncDevice, reportClientError } from "../controllers/analyticsController.js";

const router = express.Router();

// Background calls from the app for the owner analytics. They always answer 204 quickly.
router.post("/device", authMiddleware, syncDevice);
router.post("/error", express.json({ limit: "4kb" }), reportClientError);

export default router;
