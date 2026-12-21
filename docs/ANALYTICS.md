# Owner analytics: PWA, notifications, retention, technical health

The owner dashboard (`/owner`) now has seven tabs: **Overview, Student engagement, Resources,
Academic activity, PWA & notifications, Retention, Technical health**. Every metric that existed
before is still there, with the same definition, moved into the tab it belongs to. A date range
(Today, Last 7 days, Last 30 days, All time) drives the four analytics tabs. Each of those tabs
shows a comparison with the previous period, a tooltip for each definition, loading, empty and
error states, an "Updated" time and a CSV export of aggregate numbers only. All day boundaries use
India time (Asia/Kolkata), and every timestamp is stored in UTC.

## 1. Files

**Backend (new):**
- `config/analytics.js`: settings (class size, thresholds, baseline).
- `controllers/analyticsController.js`: device sync, client errors, notification clicks.
- `controllers/ownerAnalyticsController.js`: the owner endpoints, the health check and the rollup.
- Models: `models/AnalyticsDevice.js`, `PushDispatch.js`, `PushClick.js`, `MetricBucket.js`,
  `AppError.js`, `HealthCheck.js`, `HealthDaily.js`, `StudentEngagement.js`, `AnalyticsMeta.js`.
- `routes/analyticsRoutes.js`.
- `scripts/backfillAnalytics.js`.
- Calculations in `utils/analytics/`:
  - `time.js`: India-time days and date ranges.
  - `retention.js`: the pure retention maths.
  - `metrics.js`: request metrics, latency histogram, percentiles.
  - `errors.js`: sanitiser and error log.
  - `health.js`: statuses and suspicious sign-in rules.
  - `device.js`: coarse user-agent parsing.
  - `engagement.js`: lifetime engagement and backfill.
- Tests in `tests/`: `time.test.js`, `retention.test.js`, `health.test.js` and
  `api.integration.test.js` (runs against an in-memory MongoDB).

**Backend (modified):**
- `server.js`: request metrics middleware, sanitised error capture, a final error handler,
  `trust proxy` on Vercel and the `/api/analytics` routes.
- `config/db.js`: counts database connection failures.
- `utils/activity.js`: adds the "read" action, the lifetime engagement hook and a retry when two
  writes for the same day race.
- `utils/push.js`: sends only to active subscriptions, marks expired ones instead of deleting them,
  and records each send as a dispatch with a click id.
- `controllers/pushController.js`: unsubscribe and logout now mark the subscription instead of
  deleting it; subscribe records first and last verification.
- `controllers/ownerController.js`: the roster gets each student's lifetime last active day.
- Models: `Activity` (adds `pwa`), `PushSubscription` (adds status fields), `SecurityLog` (adds an
  index).
- Routes: `ownerRoutes.js`, `pushRoutes.js`, `cronRoutes.js`.
- `package.json`: `npm test` and `npm run backfill-analytics`, plus the dev dependency
  `mongodb-memory-server`.
- `.env.example`.

**Frontend (new):**
- `src/utils/telemetry.js`.
- `src/components/owner/theme.js` and `ui.jsx`: the shared dashboard pieces, moved out of
  `OwnerDashboard.jsx`.
- `src/components/owner/OverviewSummary.jsx`, `AdoptionTab.jsx`, `RetentionTab.jsx`,
  `HealthTab.jsx`.
- `src/demo/mockOwner.js`: demo-mode owner data. Sign in with `owner` in `npm run demo`.

**Frontend (modified):**
- `src/pages/OwnerDashboard.jsx`: tabs and range filter, roster last active date.
- `src/utils/push.js`: device id, sync after changes, logout reason.
- `src/main.jsx`: starts telemetry and reports service worker failures.
- `src/context/AuthContext.jsx`: syncs the device after sign-in and when the app opens.
- `src/demo/mockApi.js`: owner routes for demo mode.
- `public/sw.js`: reports notification taps.

## 2. Schema changes and indexes

Every change is additive. No migration has to run, and nothing is deleted or rewritten.

**Changes to existing collections**

| Collection | Change |
|---|---|
| `pushsubscriptions` | New fields: `status` (active, unsubscribed, signed_out, expired, revoked), `firstSubscribedAt`, `lastVerifiedAt`, `endedAt`, `deviceId`, `failures`, `lastFailureAt`, `lastFailureCode`. `keys` is no longer required (the keys are removed when a subscription ends). Rows saved before this change have no `status` and count as active. New TTL index `{endedAt}` of 180 days: it only removes ended subscriptions, never active ones. |
| `activities` | New field `pwa: Boolean`. The existing 120-day TTL is unchanged. |
| `securitylogs` | New index `{eventType, createdAt}`. |

**New collections**

| Collection | Indexes |
|---|---|
| `analyticsdevices` | unique `{userId, deviceId}`, `{install.firstDetectedAt}`, `{lastSeenAt}` |
| `pushdispatches` | TTL `{at}` of 400 days |
| `pushclicks` | unique `{dispatchId, subscriptionId}` (deduplicates taps), TTL `{at}` of 400 days |
| `metricbuckets` | unique `{hour, route}`, TTL `{hour}` of 90 days |
| `apperrors` | unique `{fingerprint, day}`, `{lastAt}`, TTL `{firstAt}` of 30 days |
| `healthchecks` | `{source, at}`, TTL of 400 days |
| `healthdailies` | unique `{day}`, no expiry (keeps history after the hourly buckets expire) |
| `studentengagements` | unique `{userId}`, no expiry (each student's list of active days, so cohort retention outlives the 120-day Activity TTL) |
| `analyticsmetas` | unique `{key}` |

## 3. New API endpoints

The owner endpoints all go through `authMiddleware` and `ownerOnly`. A request without a token
gets 401, and anyone who isn't the owner gets 404, CRs included.

- `GET /api/owner/analytics/summary?range=`
- `GET /api/owner/analytics/adoption?range=`
- `GET /api/owner/analytics/retention?range=&cohort=week|day`
- `GET /api/owner/analytics/health?range=`
- `POST /api/owner/analytics/backfill`: idempotent.

Background calls from the app always answer 204:

- `POST /api/analytics/device`: requires sign-in, writes at most once a minute per device.
- `POST /api/analytics/error`: no sign-in needed; 4 KB body limit; 30 per IP per hour.
- `POST /api/push/click`: no sign-in (the service worker has no token); counted once per device
  per notification.

## 4. Definitions and how they are calculated

Student numbers come from class members in the open classes. CRs are included and the owner is
always excluded. CRs also get their own panel. A student who uses several devices is counted once
(distinct `userId`).

**Engagement and retention**

- **Active day:** an India-time day on which the student opened the app while signed in, signed
  in, or did any action.
- **Meaningful day:** a day with at least one of: opening a material, uploading, a Helpful vote, a
  report, a forum question or reply, reading an announcement (new "read" action), sending
  feedback, or CR work.
- **DAU, WAU, MAU:** distinct students active today, in the last 7 days and in the last 30 days
  (today included). DAU/WAU and DAU/MAU are ratios of these.
- **Newly active:** the student's first ever active day falls in the period.
- **Returning:** active in the period and also active on some earlier day.
- **Reactivated:** a returning student whose last active day before the period is at least
  `REACTIVATION_GAP_DAYS` (14) days before their first active day in it.
- **Weekly returning rate:** the share of students active 8–14 days ago who were also active in
  the last 7 days.
- **Day N retention, exact:** the share of a registration cohort (by day or by ISO week) that is
  active on exactly day registration + N.
- **Day N retention, rolling:** active on day registration + N or any later day.
- **Cohort eligibility:** a cohort's cell is shown only when every member's day N has fully
  passed. Otherwise it shows "Not enough data" with the date it becomes available. The "All
  eligible" row is weighted per student.
- **Lower-bound cells:** cells whose target day falls before the first daily Activity row
  (tracking began around 1 Dec 2026) are marked ≥. Those cells rest on sign-ins and dated content
  only.

**PWA**

- **Confirmed installation:** the browser fired `appinstalled` on that device.
- **Inferred installation:** the app was opened in standalone mode (`display-mode: standalone`,
  `fullscreen`, or `navigator.standalone` on iOS), or an old push subscription label ends in
  "(app)".
- **First detection:** the earliest of the two signals above.
- **PWA active:** an Activity row with `pwa: true`, set on a standalone launch at most once per
  device per day.

**Notifications**

- **Subscribed students:** distinct students with a subscription whose status is active.
- **Recently verified:** the browser confirmed the subscription in the last 7 days. The app
  checks `getSubscription()` when it opens.
- **Permission:** each device reports `Notification.permission` (granted, denied, default,
  unsupported or unknown).
- **Acceptance:** the push service returned 2xx. Push services don't report whether the
  notification was shown, so delivery to the device is never claimed.
- **Failure:** push service errors plus expired (404/410) subscriptions, divided by attempted
  deliveries.
- **Click-through rate:** distinct devices that tapped, divided by deliveries the push service
  accepted, for notifications sent in the period.

**Technical health**

- Every `/api` request is timed and counted per normalised endpoint per hour, using a latency
  histogram (bounds from 10 ms to 10 s plus an overflow bucket).
- Every answer carries a `Server-Timing` header: `boot` (loading the code, only on an instance's first
  request), `db` (waiting for the connection), `auth`, `app` (the endpoint itself) and `total`. The
  buckets add these up and keep a second histogram without cold starts, so the health JSON has
  `coldRequests`, `avgDbWaitMs` and `warmP95` overall and per endpoint. `boot` happens before the
  timer starts, so it is not part of p95. `/api/health` is not counted.
- Production doesn't create indexes when it connects (that slowed every cold start). The daily cron
  creates missing ones; `npm run ensure-indexes` does it at once.
- p50, p95 and p99 are estimated by interpolating within the histogram. Failed = 4xx + 5xx.
- **Status:** the API card judges student-facing requests only; owner pages (`/api/owner/*`) still count in
  the totals and the slowest-endpoints list. Healthy, Degraded or Critical, using the thresholds in `config/analytics.js`.
  Unknown means there is too little data (for example fewer than 20 requests, or no scheduled
  check). Unknown never shows as Healthy.
- **Suspicious sign-in activity:**
  - 10 or more failed sign-ins from one IP in an hour.
  - 5 or more sign-ins to non-existent roll numbers from one IP in an hour.
  - 2 or more lockouts of one account in a day.
  - IP addresses are shown masked.

## 5. Historical data recovered (backfill: automatic on first load, or `npm run backfill-analytics`)

- **Active days:** every Activity row (about 1 Dec 2026 onwards) and every `Login Success` in
  SecurityLog (all time).
- **Active and meaningful days:** uploads (`uploaderId` and `createdAt`), forum questions and
  replies (`authorId` and `createdAt`), and feedback (`userId` and `createdAt`).
- **Notifications:** existing subscriptions count as active, and their first subscription date is
  taken from `createdAt`.
- **Inferred installs:** subscriptions whose device label ends in "(app)" become inferred PWA
  installs dated at the subscription's creation. They merge into the real device when it next
  syncs.

Announcement reads have no timestamp, so they are not backfilled. No synthetic events are created.
The baseline for 30 Nov 2026 (21 registered, DAU 13, WAU 21, 1 upload, 9 subjects) appears only
as a reference table.

## 6. Tracked only from deployment onwards

- Confirmed `appinstalled` events.
- Standalone launches of installs that predate the deploy (detected the first time the updated app
  is opened; nobody has to reinstall).
- Per-device notification permission.
- Verification of subscriptions.
- Explicit unsubscriptions and logouts. These used to delete the row, so earlier ones can't be
  recovered.
- Notifications sent, push acceptance and failure, and clicks.
- API request metrics and errors.
- Browser and service worker errors.
- Database connection errors.
- Scheduled health checks.
- The "read" action.

## 7. Browser and infrastructure limits

- Browsers can't report uninstalls, so installs are "detected", never a live count.
- iOS never fires `appinstalled`, so every iOS install is inferred.
- Safari and an installed iOS app have separate storage, so they count as two devices.
- A device that never opens the updated app is invisible.
- There is no proof that a notification was delivered or shown. Clicks need the updated service
  worker, which browsers pick up within about 24 hours.
- Request metrics are buffered for up to 15 seconds per serverless instance. An instance that is
  recycled loses its buffer, so the counts are a lower bound.
- The Vercel Hobby plan allows one daily cron, so the scheduled check runs once a day. That isn't
  uptime monitoring, and the dashboard says so.
- Requests that never reach the function (for example a Vercel outage) can't be counted.
- Atlas storage comes from `dbStats`, and collection counts are estimates.
- There is no general rate limiter. The only 429 answers come from the sign-in lockout.

## 8. Environment variables and deployment configuration

None are required. These are optional and documented in `Backend/.env.example`:

- `TARGET_CLASS_SIZE` (default 50)
- `REACTIVATION_GAP_DAYS`
- `HEALTH_*` thresholds
- `SUSPICIOUS_*` thresholds

The existing `CRON_SECRET` must be set for the daily scheduled health check. The existing
`VAPID_*` keys enable push. `vercel.json` is unchanged; the health check runs inside the existing
`/api/cron/daily` job.

## 9. Tests

- **Backend:** `npm --prefix Backend test` runs 27 tests: unit tests plus integration tests
  against an in-memory MongoDB. They cover:
  - IST boundaries and ranges.
  - Exact and rolling retention, eligibility and "Not enough data".
  - Empty database, duplicate days, returning, reactivated and inactive students.
  - Percentiles, status rules, sanitising and suspicious-activity rules.
  - Analytics access returning 401 or 404 for students, CRs and forged tokens.
  - Multiple devices per student, confirmed vs inferred installs, and owner exclusion.
  - Existing subscriptions without a status, expiry on 410, unsubscribe vs logout, revoked
    permission, and deduplicated clicks.
  - Endpoints and keys never appearing in responses.
  - Backfill idempotency.
  - Request metrics and client errors.
- **Frontend:** `npx eslint` reports no new problems (only the known `motion` false positives), and
  `npm run build` succeeds.
- **Browser:** checked in demo mode (`npm run demo`, sign in as `owner`) on desktop and at 375 px.

## 10. Deploying

1. Push to `main`; Vercel builds both services. Indexes and new collections are created
   automatically when they are first used.
2. Open `/owner`. The first analytics load runs the backfill once; it is idempotent. You can also
   run `npm run backfill-analytics` locally against the production `MONGO_URI`.
3. Optionally set `TARGET_CLASS_SIZE` or thresholds in Vercel's project environment.
