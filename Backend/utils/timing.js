// Where a request's time went. Sent as a Server-Timing header (browser dev tools > Network > Timing)
// and added up per endpoint per hour in MetricBucket (utils/analytics/metrics.js).
//   boot  loading the server's code; only on the first request an instance serves
//   db    waiting for the database connection to open (a cold start)
//   auth  checking the token and loading the account
//   app   everything else, i.e. the endpoint's own queries
let bootMs = null;
export const markBooted = () => {
  bootMs = Math.round(performance.now()); // since the process started
};

export function startTiming(req, res) {
  const t = { start: performance.now(), dbMs: 0, authMs: 0, cold: false };
  req.timing = t;
  const boot = bootMs;
  bootMs = null;
  const writeHead = res.writeHead;
  res.writeHead = function (...args) {
    try {
      const total = performance.now() - t.start;
      const parts = [["db", t.dbMs], ["auth", t.authMs], ["app", Math.max(0, total - t.dbMs - t.authMs)], ["total", total]];
      if (boot !== null) parts.unshift(["boot", boot]);
      if (!res.headersSent) res.setHeader("Server-Timing", parts.map(([k, ms]) => `${k};dur=${ms.toFixed(1)}`).join(", "));
    } catch {
      /* timing must never affect a request */
    }
    return writeHead.apply(this, args);
  };
  return t;
}
