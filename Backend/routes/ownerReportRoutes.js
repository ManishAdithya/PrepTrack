import express from "express";
import { reportAuth } from "../utils/reporting/auth.js";
import { reportFor, latest, history, compareDates } from "../utils/reporting/queries.js";
import { handleMcp } from "../utils/reporting/mcp.js";

// External owner report: read-only, behind a reporting token (Authorization: Bearer ptr_...),
// never an owner sign-in. See docs/OWNER_REPORT.md. Every route here only reads.
const router = express.Router();

router.use(reportAuth);

const answer = (fn) => async (req, res) => {
  try {
    const out = await fn(req.query || {});
    res.status(out.status).json(out.body);
  } catch (err) {
    console.error("Owner report error:", err.message);
    if (!res.headersSent) res.status(500).json({ error: "server_error", message: "Couldn't build the report right now." });
  }
};

router.get("/", answer((q) => reportFor(q)));
router.get("/latest", answer(() => latest()));
router.get("/history", answer((q) => history(q)));
router.get("/compare", answer((q) => compareDates(q)));
router.post("/mcp", handleMcp);

// nothing here changes data
router.all(/.*/, (req, res) => {
  res.set("Allow", req.path === "/mcp" ? "POST" : "GET");
  res.status(req.path === "/mcp" || ["/", "/latest", "/history", "/compare"].includes(req.path) ? 405 : 404).json({ error: "not_allowed", message: "Read-only API." });
});

export default router;
