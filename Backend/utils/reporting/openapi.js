// OpenAPI 3.1 description of the external owner report. Served to the owner at
// GET /api/owner/reporting/openapi.json and saved to docs/owner-report.openapi.json
// (scripts/writeOpenApi.js).
import { SCHEMA_VERSION, PERIODS, MAX_SPAN_DAYS } from "./report.js";

const day = (description) => ({ type: "string", format: "date", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (description) => ({ description, content: { "application/json": { schema: ref("Error") } } });
const COMMON = {
  400: err("Invalid parameters (bad date, future date, window too long, conflicting parameters, or a token placed in the URL)."),
  401: err("Missing, invalid, revoked or expired reporting token."),
  403: err("HTTPS required."),
  429: { ...err("Rate limited. See the Retry-After header."), headers: { "Retry-After": { schema: { type: "integer" } } } },
  500: err("Server error."),
};

export function openApiSpec(origin = "https://<your-preptrack-domain>") {
  const section = (description) => ({ type: "object", description, additionalProperties: true, properties: { status: ref("Status"), metrics: { type: "object", additionalProperties: ref("Metric") } } });
  return {
    openapi: "3.1.0",
    info: {
      title: "PrepTrack owner report (read-only)",
      version: SCHEMA_VERSION,
      description:
        "Aggregate owner-dashboard analytics for PrepTrack, for an authorised external assistant. Read-only: no endpoint changes data. Dates and day boundaries are India time (Asia/Kolkata). Every metric is { value, status }: value is null (never 0) when it is unavailable. No personal data: no names, emails, roll numbers, IP addresses, device identifiers or message text.",
    },
    servers: [{ url: origin }],
    security: [{ reportingToken: [] }],
    paths: {
      "/api/analytics/owner-report": {
        get: {
          operationId: "getOwnerReport",
          summary: "Owner report for a window",
          description: "Give at most one of: period, date, or from + to. With none, period=7d. Window metrics follow the window; point-in-time metrics (totals, DAU/WAU/MAU, retention) describe the moment of generation. Matches the owner dashboard for the same period.",
          parameters: [
            { name: "period", in: "query", schema: { type: "string", enum: PERIODS } },
            { name: "date", in: "query", schema: day("A single India-time day (today or earlier).") },
            { name: "from", in: "query", schema: day(`Start day (with to). At most ${MAX_SPAN_DAYS} days.`) },
            { name: "to", in: "query", schema: day("End day, included (with from).") },
          ],
          responses: { 200: { description: "The report.", content: { "application/json": { schema: ref("Report") } } }, ...COMMON },
        },
      },
      "/api/analytics/owner-report/latest": {
        get: { operationId: "getLatestOwnerReport", summary: "Latest report (today so far, India time)", responses: { 200: { description: "The report.", content: { "application/json": { schema: ref("Report") } } }, ...COMMON } },
      },
      "/api/analytics/owner-report/history": {
        get: {
          operationId: "getOwnerReportHistory",
          summary: "Daily history from snapshots and stored records",
          parameters: [{ name: "days", in: "query", schema: { type: "integer", minimum: 1, maximum: MAX_SPAN_DAYS, default: 30 } }],
          responses: { 200: { description: "One entry per day, oldest first.", content: { "application/json": { schema: ref("History") } } }, ...COMMON },
        },
      },
      "/api/analytics/owner-report/compare": {
        get: {
          operationId: "compareOwnerReport",
          summary: "Compare two dates and the window between them",
          parameters: [
            { name: "from", in: "query", required: true, schema: day("Earlier day.") },
            { name: "to", in: "query", required: true, schema: day("Later day (today or earlier).") },
          ],
          responses: { 200: { description: "Changes.", content: { "application/json": { schema: ref("Compare") } } }, ...COMMON },
        },
      },
      "/api/analytics/owner-report/mcp": {
        post: {
          operationId: "ownerReportMcp",
          summary: "MCP (Streamable HTTP, JSON responses, stateless)",
          description: "JSON-RPC 2.0 for Model Context Protocol clients. Methods: initialize, ping, tools/list, tools/call. Tools (all read-only): get_latest_analytics, get_analytics_for_date, get_analytics_history, compare_analytics_periods.",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["jsonrpc", "method"], properties: { jsonrpc: { const: "2.0" }, id: { type: ["string", "integer"] }, method: { type: "string" }, params: { type: "object" } } } } } },
          responses: { 200: { description: "JSON-RPC response.", content: { "application/json": { schema: { type: "object" } } } }, 202: { description: "Notification accepted." }, ...COMMON },
        },
      },
    },
    components: {
      securitySchemes: {
        reportingToken: { type: "http", scheme: "bearer", description: "A read-only reporting token (ptr_…) created in the owner dashboard → External Analytics Integration. Send it only in the Authorization header." },
      },
      schemas: {
        Status: { type: "string", enum: ["available", "unavailable", "insufficient_data", "inferred", "partially_tracked"] },
        Metric: {
          type: "object",
          required: ["value", "status"],
          properties: {
            value: { type: ["number", "integer", "boolean", "string", "null"] },
            status: ref("Status"),
            unit: { type: "string" },
            previous: { type: ["number", "null"], description: "Same metric in the previous window, when compared." },
            change_pct: { type: ["number", "null"], description: "Percent change vs previous (null when previous is 0)." },
            numerator: { type: ["number", "null"] },
            denominator: { type: ["number", "null"] },
            reason: { type: "string" },
          },
          additionalProperties: true,
        },
        Change: {
          type: "object",
          properties: {
            current: { type: ["number", "null"] },
            previous: { type: ["number", "null"] },
            absolute: { type: ["number", "null"] },
            percent: { type: ["number", "null"], description: "For counts; null when previous is 0." },
            percentage_points: { type: ["number", "null"], description: "For rates." },
            status: { type: "string" },
            note: { type: "string" },
          },
        },
        Window: { type: "object", properties: { key: { type: "string" }, start_day: { type: "string" }, end_day: { type: "string" }, days: { type: ["integer", "null"] }, previous: { type: ["object", "null"] } } },
        Report: {
          type: "object",
          required: ["schema_version", "metadata", "adoption", "engagement", "retention", "resources", "forum", "academic_activity", "pwa", "notifications", "technical_health", "intelligence", "vercel_analytics", "historical_comparison", "data_quality"],
          properties: {
            schema_version: { type: "string" },
            metadata: { type: "object", properties: { generated_at: { type: "string", format: "date-time" }, timezone: { const: "Asia/Kolkata" }, period: { type: "string" }, window: ref("Window"), class_size: { type: "integer" }, source: { type: "string" } }, additionalProperties: true },
            adoption: section("Class size, registrations, adoption and registration history."),
            engagement: section("DAU/WAU/MAU, stickiness, meaningful engagement, new/returning/reactivated, frequency and actions."),
            retention: { type: "object", description: "Day 1/3/7/14/30 exact and rolling retention with numerators and denominators, cohorts by week and day, inactivity.", additionalProperties: true },
            resources: section("Uploads by status, contributors, opens, votes, reports, subjects and coverage."),
            forum: section("Threads, replies, participants, unanswered, admin vs student, reactions and emojis."),
            academic_activity: section("Exams and deadlines, announcements and readership, CR work, feedback."),
            pwa: section("Confirmed, inferred and legacy-estimated installations; standalone use; platforms; browsers."),
            notifications: section("Subscriptions, permission, deliveries (push-service acceptance, not device delivery), clicks, CTR."),
            technical_health: section("Requests, errors, latency percentiles, database, sign-in security, scheduled checks."),
            intelligence: { type: "object", description: "PYQ Lens release state and teaser metrics; analysis metrics are unavailable until it launches.", additionalProperties: true },
            vercel_analytics: { type: "object", description: "Vercel Web Analytics via Vercel's official API, or { status: unavailable, reason }.", additionalProperties: true },
            historical_comparison: { type: "object", description: "The report's day (today, or the last day of a past window; see `day`) vs the day before and a week before, 7-day averages, the manual 30 Nov 2026 baseline.", additionalProperties: true },
            data_quality: { type: "object", additionalProperties: true },
          },
          additionalProperties: true,
        },
        History: { type: "object", properties: { schema_version: { type: "string" }, metadata: { type: "object" }, days: { type: "array", items: { type: "object", properties: { day: { type: "string" }, snapshot: { type: "object" }, headline: { type: ["object", "null"] }, facts: { type: "object", additionalProperties: { type: ["number", "null"] } }, facts_source: { type: "string" }, complete_day: { type: "boolean" }, lower_bound: { type: "boolean" } } } }, reference_baseline: { type: "object" } } },
        Compare: { type: "object", properties: { schema_version: { type: "string" }, metadata: { type: "object" }, day_vs_day: { type: "object" }, window_vs_previous: { type: "object" }, moving_average_7d: { type: "array", items: { type: "object" } }, vs_reference_baseline: { type: "object" }, trend: { type: "array", items: { type: "object" } } } },
        Error: { type: "object", required: ["error", "message"], properties: { error: { type: "string" }, message: { type: "string" } } },
      },
    },
  };
}
