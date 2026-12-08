import { test } from "node:test";
import assert from "node:assert/strict";
import { statusFor, worst, overallStatus, suspiciousActivity, maskIp } from "../utils/analytics/health.js";
import { percentileFromHist, bucketIndex, LATENCY_BOUNDS, normalizePath } from "../utils/analytics/metrics.js";
import { sanitize } from "../utils/analytics/errors.js";
import { platformOf, browserOf, parseLegacyLabel, normPermission } from "../utils/analytics/device.js";

test("status thresholds and unknown", () => {
  const th = { degraded: 1, critical: 5 };
  assert.equal(statusFor(0.5, th), "healthy");
  assert.equal(statusFor(1, th), "degraded");
  assert.equal(statusFor(7, th), "critical");
  assert.equal(statusFor(null, th), "unknown");
  assert.equal(worst(["healthy", "unknown"]), "unknown"); // missing data is never "healthy"
  assert.equal(worst([]), "unknown");
  assert.deepEqual(overallStatus([{ status: "unknown" }, { status: "unknown" }]), { status: "unknown", partial: true });
  assert.deepEqual(overallStatus([{ status: "healthy" }, { status: "unknown" }]), { status: "healthy", partial: true });
  assert.deepEqual(overallStatus([{ status: "healthy" }, { status: "critical" }]), { status: "critical", partial: false });
});

test("latency percentiles from the histogram", () => {
  const hist = new Array(LATENCY_BOUNDS.length + 1).fill(0);
  for (let i = 0; i < 100; i++) hist[bucketIndex(i < 90 ? 40 : 900)]++;
  const p50 = percentileFromHist(hist, 50, 900);
  assert.ok(p50 > 25 && p50 <= 50, `p50 ${p50}`);
  const p95 = percentileFromHist(hist, 95, 900);
  assert.ok(p95 > 750 && p95 <= 900, `p95 ${p95}`);
  assert.equal(percentileFromHist(new Array(15).fill(0), 95), null);
  const slow = new Array(15).fill(0);
  slow[14] = 3; // overflow bucket reports the slowest request actually seen
  assert.equal(percentileFromHist(slow, 99, 12345), 12345);
});

test("route normalisation hides ids", () => {
  assert.equal(normalizePath("/api/upload/6751c0a1b2c3d4e5f6a7b8c9/open?x=1"), "/api/upload/:id/open");
  assert.equal(normalizePath("/api/exams/42/"), "/api/exams/:id");
});

test("error messages are sanitised", () => {
  process.env.JWT_SECRET = "super-secret-value-123";
  const msg = sanitize(
    new Error(
      "Failed for aditi@college.edu AM.EN.U4EEE24140 token=abc123 Bearer eyJhbGciOi.eyJpZCI6.sig mongodb+srv://u:p@cluster0/x https://fcm.googleapis.com/fcm/send/abcdefghijklmnopqrstuvwxyz0123456789 super-secret-value-123 user 6751c0a1b2c3d4e5f6a7b8c9 from 203.0.113.9\n    at secret (/app/x.js:1:1)"
    )
  );
  for (const bad of ["aditi@", "U4EEE24140", "abc123", "eyJ", "cluster0", "abcdefghijklmnop", "super-secret", "6751c0a1", "203.0.113.9", "/app/x.js"]) assert.ok(!msg.includes(bad), `${bad} leaked: ${msg}`);
  assert.ok(msg.includes("[url:fcm.googleapis.com]"));
  assert.ok(sanitize("x".repeat(1000)).length <= 240);
});

test("suspicious sign-in rules", () => {
  const at = new Date("2026-12-08T10:15:00Z");
  const logs = [];
  for (let i = 0; i < 10; i++) logs.push({ eventType: "Login Failure", ipAddress: "203.0.113.9", userId: i < 5 ? null : "u1", createdAt: at });
  logs.push({ eventType: "Account Lock", userId: "abcdef1234", createdAt: at }, { eventType: "Account Lock", userId: "abcdef1234", createdAt: at });
  const out = suspiciousActivity(logs, { failuresPerIpPerHour: 10, unknownAccountsPerIpPerHour: 5, lockoutsPerAccountPerDay: 2 });
  assert.deepEqual(out.map((o) => o.rule).sort(), ["failures-per-ip", "lockouts-per-account", "unknown-accounts-per-ip"]);
  assert.ok(out.every((o) => !String(o.ip || "").includes(".9")));
  assert.equal(maskIp("::ffff:10.1.2.3"), "10.1.2.x");
  assert.equal(suspiciousActivity(logs.slice(0, 4), { failuresPerIpPerHour: 10, unknownAccountsPerIpPerHour: 5, lockoutsPerAccountPerDay: 2 }).length, 0);
});

test("device parsing is coarse", () => {
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
  assert.equal(platformOf(android), "android");
  assert.equal(platformOf(iphone), "ios");
  assert.equal(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "ios"), "ios"); // iPadOS sends a Mac UA; the touch-based hint wins
  assert.equal(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"), "desktop");
  assert.equal(browserOf(android), "Chrome");
  assert.equal(browserOf(iphone), "Safari");
  assert.equal(browserOf("... Chrome/131 Edg/131"), "Edge");
  assert.deepEqual(parseLegacyLabel("Android · Chrome (app)"), { platform: "android", browser: "Chrome", standalone: true });
  assert.equal(parseLegacyLabel("Windows · Edge").standalone, false);
  assert.equal(normPermission("weird"), "unknown");
});
