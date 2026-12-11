// Demo mode only (`npm run demo`, sign in with "owner"): sample data for the owner dashboard so its
// layout can be checked without a backend. Never used in production builds' real API calls.
const DAY = 86400000;
const dayKey = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const daysBack = (n) => Array.from({ length: n }, (_, i) => dayKey(Date.now() - (n - 1 - i) * DAY));
const wave = (i, base, amp) => Math.max(0, Math.round(base + amp * Math.sin(i / 2.3) + ((i * 7) % 3) - 1));
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();

export const owner = { _id: "o1", name: "PrepTrack Owner", email: "owner@college.edu", branch: "EEE", batch: 2024, role: "student", isOwner: true, rollNumber: "OWNER" };

const roster = Array.from({ length: 24 }, (_, i) => {
  const n = String(i + 1).padStart(3, "0");
  const since = i % 7 === 6 ? 20 : i % 3;
  return {
    _id: `r${i}`,
    name: `Student ${i + 1}`,
    displayName: i % 4 ? `S${i + 1}` : "",
    rollNumber: `AM.EN.U4EEE24${n}`,
    email: `s${i + 1}@am.students.amrita.edu`,
    role: i < 2 ? "admin" : "student",
    joined: iso((10 - (i % 9)) * DAY),
    lastSeen: since < 15 ? iso(since * DAY + 3600000) : null,
    lastActiveDay: dayKey(Date.now() - since * DAY),
    daysSinceActive: since,
    activeDaysAllTime: 9 - (i % 6),
    daysActive: 8 - (i % 6),
    actions: 12 - (i % 9),
    uploads: i % 5 === 0 ? 2 : 0,
    live: i % 5 === 0 ? 1 : 0,
    xp: (i * 13) % 90,
    posts: i % 4 === 0 ? 1 : 0,
    replies: i % 3,
    hidden: i === 5,
    locked: false,
  };
});

export function overview() {
  const d30 = daysBack(30);
  return {
    generatedAt: new Date().toISOString(),
    classes: ["EEE 2024"],
    users: {
      students: 24, crs: 2, demoAccounts: 0, displayNames: 18, hiddenFromLeaderboard: 1, activeToday: 11, active7: 21, active30: 23, quiet30: 1, doers7: 15, doers30: 20,
      actions30: { open: 140, upload: 9, helpful: 22, report: 1, post: 8, reply: 19, feedback: 3, moderate: 14 },
      signups: daysBack(60).map((day, i) => ({ day, n: i > 48 && i < 53 ? (i % 3) + 3 : 0 })),
      dailyActive: d30.map((day, i) => ({ day, n: i < 19 ? 0 : wave(i, 12, 4), did: i < 19 ? 0 : wave(i, 7, 3) })),
      classes: [{ branch: "EEE", batch: 2024, students: 24, crs: 2 }],
      roster,
    },
    content: {
      total: 12, byStatus: { approved: 9, pending: 2, rejected: 1, reported: 0, revision: 0 }, byType: { note: 6, ppt: 3, pyq: 2, other: 1 },
      byKind: { link: 5, pdf: 5, ppt: 2, doc: 0, photo: 0, file: 0 }, linkHosts: { "Google Drive": 5 }, approvedBy: { moderator: 6, community: 2, trusted: 1 },
      helpful: 22, reports: 1, uploaders: 5, topUploaders: [{ name: "S1", role: "admin", uploads: 4, live: 4, xp: 60 }, { name: "S6", role: "student", uploads: 3, live: 2, xp: 30 }],
      uploadsPerWeek: Array.from({ length: 12 }, (_, i) => ({ week: dayKey(Date.now() - (11 - i) * 7 * DAY), n: i > 9 ? 5 + i - 10 : 0 })), oldestPendingHours: 20,
    },
    subjectsBySemester: [1, 2, 3, 4, 5, 6].map((semester) => ({
      semester,
      subjects: semester === 6 ? ["Power Systems", "Control Systems", "Embedded Systems"].map((name, i) => ({ _id: `sub${i}`, name, code: `19EEE30${i}`, createdBy: "S1", createdAt: iso(9 * DAY), total: 4 - i, live: 3 - i, pending: 1, kinds: { link: 2, pdf: 2 - i, ppt: 0, doc: 0, photo: 0, file: 0 }, types: { note: 2, ppt: 1, pyq: 1 - (i ? 1 : 0), other: 0 }, lastUpload: iso(DAY) })) : [],
      unsorted: null,
      uploads: semester === 6 ? 9 : 0,
    })),
    currentSemester: 6,
    noSemester: null,
    forum: { discussions: 8, comments: 19, unanswered: 2, avgReplies: 2.4, people: 12, topTags: [{ tag: "power-systems", n: 3 }], topThreads: [{ _id: "t1", title: "Load flow doubt", author: "S3", replies: 6, createdAt: iso(2 * DAY) }], postsPerWeek: Array.from({ length: 12 }, (_, i) => ({ week: dayKey(Date.now() - (11 - i) * 7 * DAY), n: i > 9 ? 4 : 0 })), commentsPerWeek: Array.from({ length: 12 }, (_, i) => ({ week: dayKey(Date.now() - (11 - i) * 7 * DAY), n: i > 9 ? 9 : 0 })) },
    exams: { upcoming: 2, total: 3, past: 1, thisWeek: 1, byType: { "Mid-sem": 2, Quiz: 1 }, next: [{ _id: "e1", subject: "Power Systems", type: "Mid-sem", date: iso(-3 * DAY), maxMarks: 50, venue: "AB3" }] },
    announcements: { total: 5, last30: 5, highPriority: 1, avgReadPct: 64, latest: [{ _id: "n1", message: "Mid-sem timetable is out.", priority: true, createdAt: iso(DAY), createdBy: "S1", readPct: 71 }] },
    announcements30: 5,
    leaderboard: { xpTotal: 420, flagged: 0, top: [{ name: "S1", score: 60, contributions: 4, flagged: false }] },
    security: { failed7: 4, locks30: 0, resets30: 1, lockedNow: 0, mustChange: 0 },
    signIns: [{ _id: "l1", ok: true, at: iso(3600000), name: "Student 1", displayName: "S1", rollNumber: "AM.EN.U4EEE24001", role: "admin" }],
    xpTotal: 420,
    storage: { dataMB: 3.1, usedMB: 6.4, limitMB: 512 },
    feedback: { new: 1, total: 3, byKind: { Issue: 1, Improvement: 1, Comment: 1 }, byStatus: { new: 1, seen: 1, resolved: 1 } },
    subjects: 9,
    attention: [{ level: "warning", text: "Demo data: sign in against the real backend to see your class." }],
  };
}

const RANGE_DAYS = { today: 1, "7d": 7, "30d": 30, all: 11 };
const meta = (range) => {
  const n = RANGE_DAYS[range] || 7;
  return {
    generatedAt: new Date().toISOString(),
    range: { key: range, startDay: dayKey(Date.now() - (n - 1) * DAY), endDay: dayKey(Date.now()), previous: range === "all" ? null : { startDay: dayKey(Date.now() - (2 * n - 1) * DAY), endDay: dayKey(Date.now() - n * DAY) } },
    timezone: "Asia/Kolkata",
  };
};
const cmp = (value, previous, range) => (range === "all" ? { value, previous: null, change: null } : { value, previous, change: previous ? Math.round(((value - previous) / previous) * 1000) / 10 : null });
const chart = (range) => daysBack(Math.max(RANGE_DAYS[range] || 7, 14));
const trend = (range) => chart(range).map((day, i, all) => {
  const live = i >= all.length - 11;
  const active = live ? wave(i, 12, 4) : 0;
  const newStudents = live && i < all.length - 7 ? Math.min(active, 4) : live ? i % 2 : 0;
  return { day, active, newStudents, returning: active - newStudents, meaningful: live ? wave(i, 7, 3) : 0 };
});

export function summary(range) {
  return {
    ...meta(range), targetClassSize: 50,
    baseline: { day: "2026-11-30", label: "Semester start (30 Nov 2026)", registered: 21, dau: 13, wau: 21, uploads: 1, subjects: 9 },
    launch: { deployed: "2026-11-28", semesterStart: "2026-11-30" },
    registered: { total: 24, crs: 2, ofClassPct: 48, newInRange: cmp(3, 2, range) },
    active: cmp(21, 19, range), meaningful: cmp(15, 11, range), returning: cmp(18, 12, range), newlyActive: cmp(3, 7, range),
    stickiness: { dau: 11, wau: 21, mau: 23, dauWau: 52.4, dauMau: 47.8 },
    uploads: cmp(7, 3, range), uploadsTotal: 12, forumQuestions: cmp(5, 3, range), forumReplies: cmp(12, 7, range), feedback: cmp(1, 2, range),
    subjects: 9, pwaStudents: 7, pushStudents: 12, trend: trend(range),
  };
}

export function adoption(range) {
  const days = chart(range);
  return {
    ...meta(range), registered: 24, targetClassSize: 50,
    pwa: {
      uniqueStudents: 7, confirmedStudents: 3, inferredOnlyStudents: 4, devices: 9, confirmedDevices: 3, inferredDevices: 6, recoveredFromPushLabels: 2,
      adoptionRegisteredPct: 29.2, adoptionClassPct: 14, newToday: 1, newThisWeek: 3, newInRange: cmp(3, 2, range), activeToday: 4, activeThisWeek: 6, activeInRange: cmp(6, 4, range),
      platforms: { android: 6, ios: 2, desktop: 1, other: 0 }, browsers: { Chrome: 6, Safari: 2, Edge: 1 }, usage30: { appDays: 31, browserOnlyDays: 74 },
      lastActivityAt: iso(40 * 60000), devicesReporting: 19,
      series: days.map((day, i) => ({ day, total: Math.max(0, Math.min(7, i - days.length + 9)), added: i > days.length - 8 && i % 2 ? 1 : 0, activeStudents: i > days.length - 10 ? wave(i, 3, 2) : 0 })),
    },
    push: {
      configured: true, uniqueStudents: 12, devices: 15, recentlyVerified: 11, neverVerified: 2,
      permission: { granted: 14, denied: 2, default: 6, unsupported: 1, unknown: 0 }, permissionStudentsGranted: 12, subscriptionsWithoutDeviceReport: 2,
      adoptionRegisteredPct: 50, reachClassPct: 24, newToday: 1, newThisWeek: 4, newInRange: cmp(4, 6, range),
      ended: { unsubscribed: 1, signed_out: 2, expired: 1, revoked: 0 }, endedInRange: { unsubscribed: 1, signed_out: 1, expired: 1, revoked: 0 }, withFailures: 0,
      delivery: { notifications: 9, attempted: 118, accepted: 115, failed: 1, expired: 1, timedOut: 1, acceptancePct: 97.5, failurePct: 1.7, clicks: 23, ctrPct: 20 },
      deliveryPrev: null, deliveryChange: range === "all" ? null : { notifications: 28.6, acceptancePct: 0.5, clicks: 15 }, clicksRecordedInRange: 23,
      byKind: { announcement: 3, forum: 4, reply: 2 },
      history: days.map((day, i) => ({ day, notifications: i > days.length - 8 ? 1 + (i % 2) : 0, attempted: i > days.length - 8 ? 15 : 0, accepted: i > days.length - 8 ? 14 + (i % 2) : 0, clicks: i > days.length - 8 ? 2 + (i % 4) : 0 })),
      growth: days.map((day, i) => ({ day, total: Math.max(0, Math.min(13, i - days.length + 15)), added: 0, newDevices: i > days.length - 12 && i % 3 === 0 ? 2 : 0 })),
      trackingSince: iso(6 * DAY),
    },
  };
}

export function retention(range, cohort) {
  const cell = (exact, rolling, partial = false) => ({ exact, rolling, returnedExact: Math.round(exact / 10), returnedRolling: Math.round(rolling / 10), eligible: 10, partial });
  const none = (on) => ({ exact: null, rolling: null, eligible: 0, availableOn: on });
  const later = (n) => dayKey(Date.now() + n * DAY);
  const cohorts = cohort === "day"
    ? [
        { cohort: "2026-11-28", size: 6, cells: { 1: cell(66.7, 100, true), 3: cell(50, 83.3, true), 7: cell(66.7, 83.3), 14: none(later(5)), 30: none(later(21)) } },
        { cohort: "2026-11-30", size: 12, cells: { 1: cell(75, 91.7), 3: cell(58.3, 83.3), 7: cell(50, 75), 14: none(later(7)), 30: none(later(23)) } },
        { cohort: "2026-12-03", size: 6, cells: { 1: cell(50, 83.3), 3: cell(33.3, 66.7), 7: none(later(3)), 14: none(later(10)), 30: none(later(26)) } },
      ]
    : [
        { cohort: "2026-11-23", size: 6, cells: { 1: cell(66.7, 100, true), 3: cell(50, 83.3, true), 7: cell(66.7, 83.3), 14: none(later(5)), 30: none(later(21)) } },
        { cohort: "2026-11-30", size: 18, cells: { 1: cell(66.7, 88.9), 3: cell(50, 77.8), 7: none(later(3)), 14: none(later(10)), 30: none(later(26)) } },
      ];
  const overall = { 1: { eligible: 24, exact: 66.7, rolling: 91.7, partial: true }, 3: { eligible: 24, exact: 50, rolling: 79.2, partial: true }, 7: { eligible: 18, exact: 55.6, rolling: 77.8, partial: false }, 14: { eligible: 0, exact: null, rolling: null, partial: false }, 30: { eligible: 0, exact: null, rolling: null, partial: false } };
  return {
    ...meta(range),
    definitions: {
      active: "Seen on PrepTrack that day: opened the app while signed in, signed in, or did any action (India time).",
      meaningful: "Did a meaningful academic action that day: open, upload, helpful, report, post, reply, read, feedback, moderate.",
      exact: "Day N (exact): share of a cohort active on exactly the Nth day after registration.",
      rolling: "Day N (rolling): share of a cohort active on the Nth day after registration or any later day.",
      eligibility: "A cohort's Day N appears once every member registered at least N full days ago; earlier it shows Not enough data.",
      reactivated: "Returning after at least 14 days without activity.",
      partial: "Cells marked ≥ fall before daily activity tracking began; they rest on sign-ins and dated content only, so they are lower bounds.",
    },
    evidenceSince: "2026-12-01",
    backfill: { version: 1, students: 23, activeDays: 160, meaningfulDays: 70, sources: { activityRows: 140, signIns: 61, uploads: 12, forumQuestions: 8, feedback: 3 }, inferredInstallsFromPushLabels: 2, at: iso(2 * 3600000) },
    registered: 24, targetClassSize: 50,
    stickiness: { dau: 11, wau: 21, mau: 23, dauWau: 52.4, dauMau: 47.8 },
    stickinessMeaningful: { dau: 6, wau: 15, mau: 20, dauWau: 40, dauMau: 30 },
    weeklyReturning: { previousWeekActive: 19, returned: 16, rate: 84.2 },
    period: { active: cmp(21, 19, range), newlyActive: cmp(3, 7, range), returning: cmp(18, 12, range), reactivated: cmp(0, 0, range), meaningful: cmp(15, 11, range), beyondRegistration: cmp(20, 14, range) },
    cohorts: { groupBy: cohort, field: "days", cohorts, overall },
    cohortsMeaningful: { groupBy: cohort, field: "meaningfulDays", cohorts: cohorts.map((c) => ({ ...c, cells: Object.fromEntries(Object.entries(c.cells).map(([k, v]) => [k, v.exact == null ? v : { ...v, exact: Math.round(v.exact * 0.6), rolling: Math.round(v.rolling * 0.8) }])) })), overall: Object.fromEntries(Object.entries(overall).map(([k, v]) => [k, v.exact == null ? v : { ...v, exact: Math.round(v.exact * 0.6), rolling: Math.round(v.rolling * 0.8) }])) },
    checkpoints: [1, 3, 7, 14, 30],
    trend: trend(range),
    frequency: [{ key: "0", label: "0 days", students: 1 }, { key: "1", label: "1 day", students: 3 }, { key: "2-3", label: "2–3 days", students: 6 }, { key: "4-7", label: "4–7 days", students: 9 }, { key: "8-14", label: "8–14 days", students: 5 }, { key: "15+", label: "15+ days", students: 0 }],
    frequencyMeaningful: [{ key: "0", label: "0 days", students: 4 }, { key: "1", label: "1 day", students: 7 }, { key: "2-3", label: "2–3 days", students: 8 }, { key: "4-7", label: "4–7 days", students: 5 }, { key: "8-14", label: "8–14 days", students: 0 }, { key: "15+", label: "15+ days", students: 0 }],
    inactivity: { never: 1, 3: 4, 7: 2, 14: 1, 30: 0 },
    cr: { count: 2, stickiness: { dau: 2, wau: 2, mau: 2, dauWau: 100, dauMau: 100 }, crWorkInRange: 14, activeInRange: 2 },
  };
}

export function health(range) {
  const hourly = range === "today";
  const labels = hourly ? Array.from({ length: 10 }, (_, i) => new Date(Date.now() - (9 - i) * 3600000).toISOString()) : chart(range);
  return {
    ...meta(range),
    overall: { status: "healthy", partial: true },
    components: [
      { key: "api", label: "API", status: "healthy", reason: "5xx 0.2% · p95 640 ms" },
      { key: "db", label: "Database", status: "healthy", reason: "Ping 38 ms · storage 1.3%" },
      { key: "auth", label: "Sign-in & security", status: "healthy", reason: "0 suspicious pattern(s)" },
      { key: "frontend", label: "App in browsers", status: "healthy", reason: "2 browser error(s)" },
      { key: "push", label: "Notifications", status: "healthy", reason: "2.5% failed or unanswered" },
      { key: "cron", label: "Scheduled check", status: "unknown", reason: "No scheduled check has run yet" },
    ],
    thresholds: { minRequests: 20, errorRate5xx: { degraded: 1, critical: 5 }, p95Ms: { degraded: 1500, critical: 4000 }, dbLatencyMs: { degraded: 300, critical: 1500 }, storagePct: { degraded: 80, critical: 95 }, pushFailurePct: { degraded: 10, critical: 30 }, frontendErrors: { degraded: 10, critical: 50 }, scheduledCheckMaxAgeHours: 30, suspicious: { failuresPerIpPerHour: 10, unknownAccountsPerIpPerHour: 5, lockoutsPerAccountPerDay: 2 } },
    monitoring: {
      method: "Request-based: every API request handled by the server is timed and counted (buffered up to 15 s per server instance, so totals are a lower bound). This is not uptime monitoring.",
      scheduled: "Vercel Cron calls /api/cron/daily once a day; it pings the database and records the result. One check a day cannot establish uptime.",
      lastScheduledCheck: null,
      lastDashboardCheck: { at: new Date().toISOString(), ok: true, dbLatencyMs: 38 },
    },
    app: { requests: 4210, successful: 4102, failed: 108, s4xx: 99, s5xx: 9, unauthorized: 41, s401: 38, s403: 3, s404: 22, rateLimited: 2, rate4xxPct: 2.4, rate5xxPct: 0.2, avgMs: 182, p50: 96, p95: 640, p99: 1480, maxMs: 3900, dbConnectErrors: 0, change: range === "all" ? null : { requests: 22.1, rate5xxPct: -50, p95: -8.2 }, previous: null },
    slowest: [
      { route: "GET /api/owner/overview", requests: 31, p95: 1820, avgMs: 900, s5xx: 0 },
      { route: "POST /api/upload", requests: 12, p95: 1450, avgMs: 700, s5xx: 1 },
      { route: "GET /api/discussions", requests: 640, p95: 410, avgMs: 160, s5xx: 0 },
    ],
    failing: [{ route: "POST /api/upload", s5xx: 1 }],
    series: labels.map((label, i) => ({ label, requests: wave(i, hourly ? 60 : 420, hourly ? 25 : 120), s4xx: i % 3, s5xx: i % 5 === 0 ? 1 : 0, p95: wave(i, 600, 150), avgMs: wave(i, 180, 40) })),
    errors: {
      recent: [
        { at: iso(3 * 3600000), firstAt: iso(5 * 3600000), severity: "error", component: "api", message: "Upload Error: MongoServerError: E11000 duplicate key error", route: "", count: 1 },
        { at: iso(26 * 3600000), firstAt: iso(26 * 3600000), severity: "error", component: "frontend", message: "TypeError: Cannot read properties of undefined (reading 'map')", route: "/resources", count: 2 },
        { at: iso(30 * 3600000), firstAt: iso(30 * 3600000), severity: "warning", component: "push", message: "Subscribe failed: AbortError Registration failed - push service error", route: "/", count: 1 },
      ],
      byComponent: { api: 1, frontend: 2, push: 1 }, total: 4, frontend: 2,
    },
    database: { connected: true, pingMs: 38, storageMB: 6.4, dataMB: 3.1, limitMB: 512, storagePct: 1.3, collections: { users: 25, materials: 12, discussions: 8, subjects: 9, announcements: 5, feedback: 3, activity: 160, pushSubscriptions: 19, securityLogs: 90 }, failedOperations: 1, connectionErrors: 0 },
    auth: { signIns: cmp(28, 33, range), failedSignIns: cmp(4, 6, range), lockouts: cmp(0, 1, range), passwordResets: cmp(1, 0, range), unauthorized: cmp(41, 37, range), rateLimited: cmp(2, 0, range), rateLimitNote: "429 answers come from the sign-in lockout (5 wrong passwords). There is no general per-IP rate limiter.", suspicious: [] },
    pwaPush: { serviceWorkerFailures: 0, subscribeFailures: 1, pushServiceErrors: 1, unansweredDeliveries: 1, dispatchFailures: 2, dispatches: 9, attempted: 118 },
  };
}
