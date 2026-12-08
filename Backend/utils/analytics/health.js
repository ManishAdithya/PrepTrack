// Health status rules: Healthy, Degraded, Critical or Unknown. Unknown whenever the data needed
// to judge is missing, so the dashboard never shows "Healthy" without evidence.
// Thresholds live in config/analytics.js (overridable in .env).

export const STATUS_ORDER = ["healthy", "unknown", "degraded", "critical"];

// value >= critical -> critical, >= degraded -> degraded, else healthy; null/undefined -> unknown
export function statusFor(value, { degraded, critical }) {
  if (value === null || value === undefined || Number.isNaN(value)) return "unknown";
  if (value >= critical) return "critical";
  if (value >= degraded) return "degraded";
  return "healthy";
}

// The worst of several statuses. Unknown outranks Healthy: missing data is never reported as fine.
export function worst(statuses) {
  const list = statuses.filter(Boolean);
  if (!list.length) return "unknown";
  return list.reduce((a, b) => (STATUS_ORDER.indexOf(b) > STATUS_ORDER.indexOf(a) ? b : a), "healthy");
}

// Overall status: the worst among components that have data. If some components have no data the
// result carries `partial: true` and the overall can't be Healthy-with-no-evidence: if every
// component is unknown, the overall is unknown.
export function overallStatus(components) {
  const known = components.filter((c) => c.status !== "unknown");
  if (!known.length) return { status: "unknown", partial: true };
  return { status: worst(known.map((c) => c.status)), partial: known.length < components.length };
}

// Suspicious sign-in activity from SecurityLog rows ({ eventType, ipAddress, userId, createdAt, details })
// using one-hour windows per IP and one-day windows per account.
export function suspiciousActivity(logs, t) {
  const hourKey = (d) => new Date(d).toISOString().slice(0, 13);
  const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
  const perIp = new Map();
  const unknownPerIp = new Map();
  const locksPerAccount = new Map();
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const l of logs) {
    const ip = l.ipAddress || "unknown";
    if (l.eventType === "Login Failure") {
      bump(perIp, `${ip}|${hourKey(l.createdAt)}`);
      if (!l.userId) bump(unknownPerIp, `${ip}|${hourKey(l.createdAt)}`);
    }
    if (l.eventType === "Account Lock" && l.userId) bump(locksPerAccount, `${l.userId}|${dayKey(l.createdAt)}`);
  }
  const out = [];
  for (const [k, n] of perIp) if (n >= t.failuresPerIpPerHour) out.push({ rule: "failures-per-ip", ip: maskIp(k.split("|")[0]), window: `${k.split("|")[1]}:00 UTC`, count: n });
  for (const [k, n] of unknownPerIp) if (n >= t.unknownAccountsPerIpPerHour) out.push({ rule: "unknown-accounts-per-ip", ip: maskIp(k.split("|")[0]), window: `${k.split("|")[1]}:00 UTC`, count: n });
  for (const [k, n] of locksPerAccount) if (n >= t.lockoutsPerAccountPerDay) out.push({ rule: "lockouts-per-account", account: `…${k.split("|")[0].slice(-4)}`, window: k.split("|")[1], count: n });
  return out.sort((a, b) => b.count - a.count);
}

// 203.0.113.42 -> 203.0.113.x ; IPv6 keeps the first 3 groups
export function maskIp(ip) {
  const s = String(ip || "").replace(/^::ffff:/, "");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) return s.replace(/\.\d+$/, ".x");
  if (s.includes(":")) return `${s.split(":").slice(0, 3).join(":")}:…`;
  return "unknown";
}
