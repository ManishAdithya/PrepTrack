// A minimal, stateless, read-only MCP server (Streamable HTTP transport, JSON responses only) at
// POST /api/analytics/owner-report/mcp, behind the same reporting token as the REST endpoints.
// It offers exactly four tools, all read-only; there is nothing that queries the database freely,
// changes data or runs code. No server-sent event stream (GET answers 405), no sessions.
import { latest, forDate, history, compareDates } from "./queries.js";
import { SCHEMA_VERSION } from "./report.js";

const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const DATE = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "India-time date, YYYY-MM-DD" };

export const TOOLS = [
  {
    name: "get_latest_analytics",
    title: "Latest PrepTrack analytics",
    description: "Today's PrepTrack owner report so far (India time): adoption, engagement, retention, resources, forum, academic activity, PWA, notifications, technical health, PYQ Lens, Vercel Web Analytics (when configured), comparisons with yesterday, last week and the 30 Nov 2026 baseline, and data-quality notes. Aggregates only, no personal data.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ_ONLY,
  },
  {
    name: "get_analytics_for_date",
    title: "PrepTrack analytics for a date",
    description: "The owner report for one India-time date. A past date returns its stored evening snapshot when one exists (as recorded), otherwise that day's window computed now.",
    inputSchema: { type: "object", properties: { date: DATE }, required: ["date"], additionalProperties: false },
    annotations: READ_ONLY,
  },
  {
    name: "get_analytics_history",
    title: "PrepTrack daily history",
    description: "Daily figures for the last N days (registrations, active students, uploads, forum, reactions, notifications, installs, API traffic, sign-ins), with each day's snapshot status and headline numbers where a snapshot was stored.",
    inputSchema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 400, default: 30 } }, additionalProperties: false },
    annotations: READ_ONLY,
  },
  {
    name: "compare_analytics_periods",
    title: "Compare PrepTrack dates",
    description: "Compares the day `to` with the day `from`, and the window from..to with the same number of days before it: absolute, percent and percentage-point changes, 7-day moving averages and the baseline.",
    inputSchema: { type: "object", properties: { from: DATE, to: DATE }, required: ["from", "to"], additionalProperties: false },
    annotations: READ_ONLY,
  },
];

const RUN = {
  get_latest_analytics: () => latest({ compact: true }),
  get_analytics_for_date: (a) => forDate(a.date),
  get_analytics_history: (a) => history({ days: a.days === undefined ? "30" : String(a.days) }),
  compare_analytics_periods: (a) => compareDates({ from: a.from, to: a.to }),
};

const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function handleMcp(req, res) {
  const msg = req.body;
  if (Array.isArray(msg)) return res.status(400).json(rpcError(null, -32600, "Batch requests are not supported."));
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return res.status(400).json(rpcError(msg?.id, -32600, "Invalid JSON-RPC request."));
  // notifications (no id) need no answer
  if (msg.id === undefined || msg.id === null) return res.status(202).end();
  const { id, method, params = {} } = msg;
  try {
    if (method === "initialize") {
      const asked = params.protocolVersion;
      return res.json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "preptrack-owner-report", title: "PrepTrack owner analytics (read-only)", version: SCHEMA_VERSION },
          instructions: "Read-only PrepTrack owner analytics. Dates are India time (Asia/Kolkata). Metrics carry a status; null means unavailable, never zero. Use get_latest_analytics for tonight's report and compare_analytics_periods or get_analytics_history for trends.",
        },
      });
    }
    if (method === "ping") return res.json({ jsonrpc: "2.0", id, result: {} });
    if (method === "tools/list") return res.json({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    if (method === "tools/call") {
      const run = RUN[params.name];
      if (!run) return res.json(rpcError(id, -32602, `Unknown tool: ${String(params.name).slice(0, 60)}`));
      const out = await run(params.arguments || {});
      const ok = out.status === 200;
      return res.json({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(out.body) }], ...(ok ? { structuredContent: out.body } : {}), isError: !ok },
      });
    }
    return res.json(rpcError(id, -32601, `Method not found: ${method.slice(0, 60)}`));
  } catch (err) {
    console.error("Owner report MCP error:", err.message);
    return res.json(rpcError(id, -32603, "Internal error"));
  }
}
