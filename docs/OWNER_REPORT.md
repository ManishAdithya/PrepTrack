# Owner report for an external assistant

A read-only, token-protected JSON version of the owner dashboard, so an authorised assistant can
fetch the numbers every evening instead of you sending screenshots. It also keeps daily snapshots,
so the history survives after the raw records expire (activity rows after 120 days, hourly request
metrics after 90).

**Status:**
- Built, and tested against an isolated in-memory database (51/51 backend tests).
- **Not yet tested end to end in production:** nothing is deployed, and no real assistant has called it yet.
- **Vercel Web Analytics:** wired to Vercel's official API. It hasn't been tried with a real token.

## 1. What was built

- **Report API:** `GET /api/analytics/owner-report`, plus `/latest`, `/history` and `/compare`.
  - Versioned JSON with 14 sections.
  - Every metric is `{ value, status }`, and `value` is `null` (never `0`) when the number isn't measured.
- **Same numbers as the dashboard:**
  - The report calls the dashboard's own calculations: `buildOverview` and `summaryData`, `adoptionData`, `retentionData` and `healthData`.
  - Those were split out of the route handlers without changing them.
  - For the same period, the report and the dashboard agree. A test checks this.
- **New figures** the dashboard didn't have:
  - Forum reactions and PrepTrack-exclusive emoji usage.
  - Students who react without posting, and first-time forum participants.
  - Material opens per window.
  - Upload counts for today, this week and this month.
  - How announcement readership is spread.
  - Current-semester subject coverage.
- **Read-only reporting credentials:**
  - Created, rotated and revoked by the owner (owner sign-in only).
  - Stored only as a SHA-256 hash, and shown once.
- **Access log:** every request, accepted or refused, kept for 90 days. It never records the token, and addresses are masked.
- **Daily snapshots** in `analytics_daily_snapshots`:
  - Taken at about 10 PM IST and stored as provisional.
  - Finalised after midnight with full-day figures, then never changed.
- **MCP endpoint** with exactly four read-only tools.
- **OpenAPI 3.1 spec:** [owner-report.openapi.json](owner-report.openapi.json).
- **Owner dashboard → External analytics tab:**
  - Status, endpoints, and the last external request.
  - Credentials: create, rotate and revoke.
  - Snapshots: last run, next run, count, generate now, recover past days.
  - Downloads (JSON report, history CSV) and the recent access log.

## 2. Files

**New**
- `Backend/models/ReportingCredential.js`
- `Backend/models/ReportingAccessLog.js`
- `Backend/models/AnalyticsDailySnapshot.js`
- `Backend/utils/reporting/`:
  - `report.js`: builds the report.
  - `dayFacts.js`: per-day figures from stored records.
  - `snapshots.js`
  - `queries.js`: report, latest, history, compare.
  - `auth.js`: tokens, the middleware and rate limits.
  - `mcp.js`
  - `vercel.js`
  - `openapi.js`
- `Backend/routes/ownerReportRoutes.js`
- `Backend/controllers/reportingController.js`: the owner-side endpoints.
- `Backend/scripts/writeOpenApi.js`
- `Backend/tests/ownerReport.test.js`
- `Frontend/src/components/owner/ReportingTab.jsx`
- `docs/OWNER_REPORT.md`
- `docs/owner-report.openapi.json`

**Changed**
- `Backend/controllers/ownerController.js`: the overview body moved into `buildOverview()`. The handler is unchanged.
- `Backend/controllers/ownerAnalyticsController.js`:
  - Data functions split out of the four handlers.
  - The read-only option (`readOnly`).
  - The report's own traffic is left out of the student-facing API status.
- `Backend/utils/analytics/time.js`: `rangeFor` and `parseDay`.
- `Backend/utils/analytics/retention.js`: the overall retention adds its numerators.
- `Backend/controllers/pyqLensController.js`: exports its two analytics helpers.
- `Backend/routes/ownerRoutes.js`, `Backend/routes/cronRoutes.js` and `Backend/server.js`
- `vercel.json`: a second cron.
- `Frontend/src/pages/OwnerDashboard.jsx`: the new tab.
- `Frontend/src/demo/mockApi.js`: a demo-mode mock.

## 3. API

| Method and path | What it returns |
| --- | --- |
| `GET /api/analytics/owner-report?period=7d\|30d\|all` | The report for a window. The default is `period=7d`. |
| `GET /api/analytics/owner-report?date=YYYY-MM-DD` | One India-time day. |
| `GET /api/analytics/owner-report?from=YYYY-MM-DD&to=YYYY-MM-DD` | A custom window, up to 400 days. |
| `GET /api/analytics/owner-report/latest` | Today so far, computed now. |
| `GET /api/analytics/owner-report/history?days=30` | One entry per day (1–400). Each has its snapshot status and source, headline numbers where a snapshot was stored, and that day's figures. |
| `GET /api/analytics/owner-report/compare?from=…&to=…` | See the list below. |
| `POST /api/analytics/owner-report/mcp` | MCP over JSON-RPC (Streamable HTTP, JSON answers, stateless). |

**What `/compare` returns:**
- Day `to` against day `from`. Counts change in absolute numbers and %; rates change in percentage points.
- The window `from..to` against the same number of days just before it:
  - sums of daily counts;
  - distinct active students, using the dashboard's own calculation.
- 7-day moving averages.
- The difference from the baseline.
- The trend over the window.

**Rules:**
- Give one of `period`, `date`, or `from`+`to`. Combining them returns 400.
- Bad dates, future dates or a window over 400 days return 400.
- A token in the URL (`?token=`, `?access_token=`, …) returns 400.
- Plain HTTP in production returns 403.
- A missing, invalid, revoked or expired token returns 401 with `WWW-Authenticate: Bearer`.
- Too many requests return 429 with `Retry-After`.
- Any method other than `GET` (or `POST` on `/mcp`) returns 405.
- Every answer is `Cache-Control: no-store`.

**Windows:**
- Window metrics follow the window you ask for: new registrations, uploads, posts, notifications, requests, and comparisons with the previous period.
- Point-in-time metrics describe the moment the report is generated: totals, DAU/WAU/MAU, retention and inactivity.
- For how a past day looked at the time, use `/history`.

**Percentages:**
- A percentage change is `null` when the earlier value is 0, with a note saying why.
- Rates change in percentage points.

**MCP tools:** `get_latest_analytics`, `get_analytics_for_date {date}`, `get_analytics_history {days}` and `compare_analytics_periods {from,to}`.
- All four are marked `readOnlyHint` and none is destructive.
- There are no other tools, resources or prompts.

## 4. Response sections

`metadata`, `adoption`, `engagement`, `retention`, `resources`, `forum`, `academic_activity`, `pwa`,
`notifications`, `technical_health`, `intelligence`, `vercel_analytics`, `historical_comparison`,
`data_quality`. Statuses: `available`, `unavailable`, `insufficient_data`, `inferred`,
`partially_tracked`.

**What each section is careful about:**
- **Retention:**
  - Day 1/3/7/14/30, exact and rolling.
  - Numerators and denominators are included.
  - Cohorts are grouped by week and by day.
  - Not-yet-eligible cells are `insufficient_data`, never 0%.
  - Cells before daily tracking began are `partially_tracked` with `lower_bound: true`.
- **PWA:** confirmed installs, standalone-only (`inferred`) and legacy estimates (`inferred`) are kept apart. A push subscription is never counted as an install.
- **Notifications:** push-service acceptance is labelled as such. It isn't device delivery and it isn't reading.
- **Academic activity:**
  - Exam subject, type and date only. No venue and no CR name.
  - Announcement text is never included.
  - Readership counts opens in the bell menu only, which undercounts reach.
- **Technical health:**
  - Counts, percentiles and statuses only.
  - Error messages are left out.
  - Suspicious sign-in patterns are reported as rule, window and count, with no addresses.
- **Intelligence:**
  - PYQ Lens release state and teaser numbers.
  - The analysis metrics are `unavailable`, because PrepTrack has no analysis or AI feature yet and makes no AI calls. They aren't 0.
- **Historical comparison:**
  - Today against yesterday and against the same day last week.
  - 7-day averages.
  - The manual baseline for 30 Nov 2026 (Day 3), which is marked `manual_reference` and never treated as an event.

**Example (sanitised, trimmed):** this was generated against an isolated in-memory test database with two test accounts. It isn't production data.

```json
{
  "schema_version": "1.0.0",
  "metadata": { "timezone": "Asia/Kolkata", "period": "7d", "window": { "key": "7d", "start_day": "2026-12-03", "end_day": "2026-12-09", "days": 7 }, "class_size": 50, "owner_excluded": true },
  "adoption": { "status": "available", "metrics": {
    "registered_students": { "value": 2, "status": "available" },
    "class_adoption_pct": { "value": 4, "status": "available", "unit": "percent" } } },
  "engagement": { "metrics": { "dau": { "value": 0, "status": "available" },
    "dau_wau_pct": { "value": null, "status": "insufficient_data", "unit": "percent" } } },
  "retention": { "overall": { "day_1": { "status": "insufficient_data", "exact_pct": null, "rolling_pct": null, "numerator_exact": null, "denominator": 0 } } },
  "notifications": { "metrics": { "click_through_rate_pct": { "value": null, "status": "insufficient_data", "unit": "percent" } } },
  "vercel_analytics": { "status": "unavailable", "configured": false, "reason": "Not configured: set WEB_ANALYTICS_TOKEN and WEB_ANALYTICS_PROJECT_ID …" },
  "historical_comparison": { "day": "2026-12-09", "today_vs_yesterday": { "registrations": { "current": 2, "previous": 0, "absolute": 2, "percent": null, "note": "Previous value was 0: percentage change is not defined." } } }
}
```

`historical_comparison.day` is the day the day-to-day comparisons describe: today, or the last day
of the window when a report covers a past date or range. The keys keep their `today_` names so the
schema stays the same.

## 5. Environment variables (names only)

| Name | Needed for | Default |
| --- | --- | --- |
| `CRON_SECRET` | Already in use. It now also runs `/api/cron/snapshot`. | none |
| `TARGET_CLASS_SIZE` | Already in use. | 50 |
| `WEB_ANALYTICS_TOKEN` | Optional. A Vercel access token that can read the project's Web Analytics. Server only. | off |
| `WEB_ANALYTICS_PROJECT_ID` | Optional. The `prj_…` id or the project name. | off |
| `WEB_ANALYTICS_TEAM_ID` | Optional. Only for team-owned projects. | none |
| `REPORTING_RATE_LIMIT_PER_HOUR` | Successful requests per token per hour. | 120 |
| `REPORTING_RATE_LIMIT_PER_MINUTE` | Burst limit per token, per server instance. | 20 |
| `REPORTING_AUTH_FAILURES_PER_15_MIN` | Bad-token attempts allowed per address. | 20 |

There is no new secret to set for the report itself. Tokens live in the database as hashes, and
they're created from the dashboard, never set in env and never committed.

## 6. Database changes

Three new collections. Nothing existing was changed or migrated.

- `reportingcredentials`
  - Index: unique `hash`.
  - Fields: `prefix`, `name`, `expiresAt`, `revokedAt`, `lastUsedAt`, `useCount`.
- `reportingaccesslogs`
  - Indexes: `{at:-1}`, `{credentialId:1, at:-1}`, and a TTL on `at` of 90 days.
- `analytics_daily_snapshots`
  - Index: unique `day`.
  - Fields: `schemaVersion`, `status` (provisional, final or failed), `source` (cron, manual, backfill or recovered), `report` (compact), `dayFacts`, `dataQuality`, `attempts`, `lastError` and `lockUntil`.

Size: one compact snapshot is roughly 30–60 KB, so about 20 MB a year. That's within the 512 MB free tier, but worth watching.

## 7. Snapshot scheduling

**What the Vercel Hobby plan allows:** cron runs **once a day**, and it starts **somewhere within the scheduled hour**.
- `vercel.json` now has `{"path": "/api/cron/snapshot", "schedule": "0 16 * * *"}`, which runs between **9:30 and 10:29 PM IST**.
- 9:55 PM exactly can't be guaranteed on Hobby. Vercel's docs point to Pro for precise timing.
- The existing 6 PM job (`/api/cron/daily`) also finalises the previous days, as a retry.

**What each run does:**
1. Finalises the last 3 complete days, recomputing their figures for the whole day.
2. Stores today's provisional snapshot.

**Why it's safe to run more than once:**
- A run claims the day's row with a 3-minute lock and a unique index, so two runs at once can't duplicate it. The second run reports `in_progress`.
- A failed run records `lastError` and releases the lock. The next run, or **Generate snapshot now**, retries.
- A day that is already final is never overwritten.

**Recovering past days:** **Recover past days** creates the missing days since the launch.
- They hold only day figures recomputed from stored records, with `source: backfill` and `report: null`.
- No point-in-time report is invented for those days.

**Hobby cron limit:** recent Vercel docs say 100 cron jobs per project on every plan; older pages said 2.
- If a deploy is refused because of the second cron, remove it from `vercel.json`.
- Then add `runSnapshotJob` to `/api/cron/daily` instead. It would run at about 6 PM, which is provisional.

**Precise 9:55 PM without paying:** an external scheduler such as GitHub Actions could call `/api/cron/snapshot` with `CRON_SECRET`. That isn't implemented here and is your call.

## 8. Authentication setup

1. Deploy, then open **Owner dashboard → External analytics → Create credential**. Give it a name and an expiry (90 days is suggested).
2. Copy the token (`ptr_…`) straight into the assistant's secret or credential setting. It isn't shown again.
3. The assistant sends `Authorization: Bearer ptr_…` over HTTPS.
4. **Rotate** issues a new token and stops the old one at once. **Revoke** stops it at once.

Up to 3 tokens can be active at a time. The token opens only the report: owner routes return 401 for
it, and owner sign-in can't be used against the report.

## 9. ChatGPT and other assistants

**Verified here:**
- REST with a Bearer token: the automated tests, run against a local server.
- MCP over JSON-RPC: the automated tests (initialize, tools/list, tools/call).

**Not verified:**
- **ChatGPT custom MCP connectors:** OpenAI's documentation lists **OAuth** or **no authentication**, and no static bearer token.
  - This server uses a bearer token. It has **no OAuth authorisation server**, so ChatGPT can't connect to the MCP endpoint as it stands.
  - Adding OAuth is a separate piece of work.
- **ChatGPT scheduled tasks (Tasks):** I couldn't confirm they can call custom GPT Actions or custom connectors, so treat that as unsupported until tested.
- **Custom GPT Actions:** they support API-key auth and can import `owner-report.openapi.json`, but that's for interactive chats, not scheduled tasks.

**Works with a bearer token today:**
- Claude Code, either as an MCP server or with `curl` in a scheduled task. For example:
  `claude mcp add --transport http preptrack-report https://<domain>/api/analytics/owner-report/mcp --header "Authorization: Bearer <token>"`
- Any scheduler that can send a header.

**Fallback if the assistant can't call APIs:** the owner can download the JSON report and history CSV from the dashboard.
- An automatic export to connected storage, such as Google Drive, isn't implemented.
- That export would need the storage provider's credentials. It's not a public URL, and the report is never published publicly.

## 10. Vercel Web Analytics

- **What Vercel offers:**
  - Vercel's Web Analytics API is official and public (May 2026): `GET https://api.vercel.com/v1/query/web-analytics/visits/count` and `/visits/aggregate`.
  - It returns **page views and visitors**, grouped by day, path, referrer, device or browser.
- **What the report includes:**
  - Visitors and page views for today, 7 days and 30 days.
  - Page views per visitor, which is derived.
  - Top pages, referrer categories, devices, browsers and a daily trend.
- **Not available:**
  - Bounce rate: the API doesn't provide it, so it's reported as `unavailable`.
- **Limits:**
  - Days are UTC, not IST.
  - Production traffic only by default.
  - On Hobby, only the last month can be queried.
  - Which token permissions are required isn't documented, so this is **untested with a real token**.
- **Off until configured:** until the `WEB_ANALYTICS_*` variables are set, the section says `unavailable`.
- **Kept apart from PrepTrack's own numbers:** Vercel's visitors are separate from PrepTrack's signed-in students and aren't comparable one to one.
- **First-party alternative:** PrepTrack already records signed-in activity (`Activity`, `AnalyticsDevice`). Anonymous page-view tracking for visitors who aren't signed in wasn't added; it would need a new client beacon and consent wording.

## 11. Tests

`npm --prefix Backend test` passes 51 tests. 15 of them are new, in `tests/ownerReport.test.js`, and all run on an in-memory database. They cover:
- **Credentials and access:**
  - Owner-only creation, and the token stored only as a hash.
  - 401 without a token, with an owner or student JWT, or with a bad token; 400 for a token in the URL; 403 over HTTP.
  - Revocation, rotation and expiry, and the limit of 3 active credentials.
  - Rate limiting: the per-token burst and failed attempts per address.
- **Read-only behaviour and privacy:**
  - No writes at all: document counts are unchanged and no health-check row is added.
  - 405 for other methods, and no-store answers.
  - No names, emails, roll numbers, ids, message text or push endpoints in the JSON.
- **Agreement with the dashboard:** DAU, WAU, registered, adoption, uploads, returning, PWA, acceptance and unanswered all match.
- **Report contents:**
  - An empty database gives nulls and statuses rather than zeros.
  - Emoji and reaction counts.
  - PWA inference, including that a subscription isn't an install.
  - Push acceptance kept separate from delivery.
- **Dates and maths:**
  - IST boundaries (18:31 UTC is already the next day), and invalid, future and conflicting dates.
  - No division by zero, and percentage points for rates.
- **Snapshots:**
  - Concurrent runs, retries and locks.
  - Provisional, then final, then never changed.
  - Backfill only fills gaps and keeps existing values.
- **Endpoints:** history and compare validation, and MCP (four read-only tools, unknown tools and methods refused, GET returns 405).
- **Vercel:** off, refused (unavailable), and the fields mapped correctly from the API's documented response shape.

Also checked:
- The frontend builds.
- The tab works in demo mode: create shows the token once, snapshot runs, and there are no console errors.

## 12. Known limitations

- **Not verified in production:**
  - No production deploy or request yet.
  - Vercel Analytics hasn't been tried with a real token.
  - ChatGPT can't use the MCP endpoint without OAuth.
- **Report timing:**
  - Building the report runs the dashboard calculations again, about 10 parallel queries, and retention twice (weekly and daily cohorts). Expect about 1–3 s on production data.
  - The rate limits keep the cost bounded.
- **Rate-limit scope:** the burst and failed-attempt limits are per server instance. The hourly limit uses the access log, so it holds across instances.
- **Snapshot timing:** within 9:30–10:29 PM IST on Hobby, not at exactly 9:55.
- **Totals:** totals count records that still exist, so deleted accounts and posts are not in past days' totals.
- **Readership:** announcement readership undercounts, because it only counts opens in the bell menu.

## 13. Deployment checklist

1. Review and commit. Deploying to Vercel happens on push to `main`, and **needs your approval**.
2. Check that `CRON_SECRET` is set in Vercel (it already is for the 6 PM job).
3. After the deploy:
   - In Vercel → Settings → Cron Jobs, check that the second cron is listed.
   - If the deploy is refused because of crons, see section 7.
4. Create a credential in **External analytics**, then call `/latest` once with it.
5. Check that **Last external request** updates and the access log shows `200 ok`.
6. Optionally click **Generate snapshot now** and **Recover past days**.
7. Optional: set `WEB_ANALYTICS_TOKEN` and `WEB_ANALYTICS_PROJECT_ID`, redeploy, and check that `vercel_analytics.status` is `available`.

## 14. Rollback

- **Stop external access at once:** revoke every credential in the dashboard. No deploy is needed.
- **Code rollback:** revert the commit.
  - The existing dashboard routes behave as before, because they call the same functions.
  - The three new collections can be left in place. They're unused after a rollback and harmless.
  - Or drop them with `db.analytics_daily_snapshots.drop()`, `db.reportingcredentials.drop()` and `db.reportingaccesslogs.drop()`. **Only drop them deliberately:** the snapshots are history that can't be rebuilt once the raw records expire.
- **Stop only the evening snapshot:** remove the second cron from `vercel.json`.
