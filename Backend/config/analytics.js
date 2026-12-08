// Settings for the owner analytics (PWA, notifications, retention, technical health).
// Every value can be overridden in .env; read at call time because dotenv loads after imports.
const num = (name, fallback) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && process.env[name] !== "" && process.env[name] !== undefined ? v : fallback;
};

// Daily boundaries for every analytics number (timestamps are stored in UTC)
export const TZ = "Asia/Kolkata";

// How many students the class has in total, the CR included and the owner excluded.
// Used for "adoption across the whole class" (registered students are counted separately).
export const targetClassSize = () => Math.max(1, Math.round(num("TARGET_CLASS_SIZE", 50)));

// Reporting references only. Nothing here is ever written to the database as events.
export const HISTORY = {
  launchDay: "2026-11-28", // soft launch (deployed)
  semesterStartDay: "2026-11-30",
  baseline: {
    day: "2026-11-30",
    label: "Semester start (30 Nov 2026)",
    registered: 21,
    dau: 13,
    wau: 21,
    uploads: 1,
    subjects: 9,
  },
};

// Retention: Day N checkpoints, and the gap after which a returning student counts as "reactivated"
export const RETENTION_DAYS = [1, 3, 7, 14, 30];
export const reactivationGapDays = () => Math.max(2, num("REACTIVATION_GAP_DAYS", 14));

// Activity kinds that count as meaningful academic actions (see utils/activity.js for how
// requests map to kinds). "visit" (just opening the app) is not one of them.
export const MEANINGFUL_KINDS = ["open", "upload", "helpful", "report", "post", "reply", "read", "feedback", "moderate"];

// Technical health thresholds. A component is Degraded at or above `degraded` and Critical at or
// above `critical`. Fewer than `minRequests` requests in the window means Unknown (too little data).
export const healthThresholds = () => ({
  minRequests: num("HEALTH_MIN_REQUESTS", 20),
  errorRate5xx: { degraded: num("HEALTH_5XX_DEGRADED_PCT", 1), critical: num("HEALTH_5XX_CRITICAL_PCT", 5) }, // % of requests
  p95Ms: { degraded: num("HEALTH_P95_DEGRADED_MS", 1500), critical: num("HEALTH_P95_CRITICAL_MS", 4000) },
  dbLatencyMs: { degraded: num("HEALTH_DB_DEGRADED_MS", 300), critical: num("HEALTH_DB_CRITICAL_MS", 1500) },
  storagePct: { degraded: num("HEALTH_STORAGE_DEGRADED_PCT", 80), critical: num("HEALTH_STORAGE_CRITICAL_PCT", 95) },
  pushFailurePct: { degraded: num("HEALTH_PUSH_DEGRADED_PCT", 10), critical: num("HEALTH_PUSH_CRITICAL_PCT", 30) }, // % of deliveries
  frontendErrors: { degraded: num("HEALTH_FE_ERRORS_DEGRADED", 10), critical: num("HEALTH_FE_ERRORS_CRITICAL", 50) }, // per window
  // A scheduled check older than this is stale (the Vercel cron runs once a day)
  scheduledCheckMaxAgeHours: num("HEALTH_CHECK_MAX_AGE_HOURS", 30),
});

// Suspicious sign-in activity. Windows are one hour long.
export const suspiciousThresholds = () => ({
  failuresPerIpPerHour: num("SUSPICIOUS_IP_FAILURES_PER_HOUR", 10),
  unknownAccountsPerIpPerHour: num("SUSPICIOUS_UNKNOWN_ACCOUNTS_PER_HOUR", 5),
  lockoutsPerAccountPerDay: num("SUSPICIOUS_LOCKOUTS_PER_DAY", 2),
});

// MongoDB Atlas free tier (same figure as the existing storage panel)
export const DB_LIMIT_MB = 512;
