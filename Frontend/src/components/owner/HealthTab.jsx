import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { container } from "../ui/motion.js";
import { ACCENT, AXIS, GRID, SERIES, STATUS, ago, dateTime, fmtPct, shortDay, useAnalytics } from "./theme.js";
import { EmptyNote, InfoTip, LoadError, Metric, Panel, StatusPill, TabBar, Tip } from "./ui.jsx";
import { TabSkeleton } from "./AdoptionTab.jsx";
import { ScrollTable } from "../ui/ScrollRow.jsx";

const legendText = (v) => <span className="text-xs text-zinc-300">{v}</span>;
const ms = (v) => (v === null || v === undefined ? null : `${v} ms`);
const SEVERITY = { critical: STATUS.critical, error: STATUS.serious, warning: STATUS.warning };
const RULES = { "failures-per-ip": "Many failed sign-ins from one address", "unknown-accounts-per-ip": "Sign-ins to roll numbers that don't exist", "lockouts-per-account": "Repeated lockouts of one account" };

function ErrorLog({ rows }) {
  const [comp, setComp] = useState("all");
  const comps = useMemo(() => ["all", ...new Set(rows.map((r) => r.component))], [rows]);
  const list = rows.filter((r) => comp === "all" || r.component === comp);
  if (!rows.length) return <EmptyNote>No errors recorded in this period.</EmptyNote>;
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5 text-xs">
        {comps.map((c) => (
          <button key={c} type="button" aria-pressed={comp === c} onClick={() => setComp(c)} className={`rounded-md border border-white/10 px-2 py-1 font-semibold ${comp === c ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white"}`}>
            {c === "all" ? "All" : c}
          </button>
        ))}
      </div>
      <ScrollTable className="fade-bottom max-h-[420px] overflow-y-auto rounded-xl border border-white/[0.06]">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="sticky top-0 bg-ink-900 text-[11px] uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-3 py-2 font-semibold">Last seen (IST)</th>
              <th className="px-3 py-2 font-semibold">Severity</th>
              <th className="px-3 py-2 font-semibold">Component</th>
              <th className="px-3 py-2 font-semibold">Error (sanitised)</th>
              <th className="px-3 py-2 text-right font-semibold">Times</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r, i) => (
              <tr key={i} className="border-t border-white/[0.06] align-top">
                <td className="whitespace-nowrap px-3 py-2 text-xs text-zinc-300">{dateTime(r.at)}</td>
                <td className="px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-zinc-200">
                    <span className="h-2 w-2 rounded-full" style={{ background: SEVERITY[r.severity] }} aria-hidden="true" />
                    {r.severity}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs text-zinc-300">{r.component}</td>
                <td className="px-3 py-2 text-xs text-zinc-200">
                  <div className="break-words">{r.message}</div>
                  {r.route && <div className="font-mono text-[11px] text-zinc-500">{r.route}</div>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-zinc-200">{r.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  );
}

export default function HealthTab({ range, overview }) {
  const { data: d, error, loading, reload } = useAnalytics("health", range);
  if (error && !d) return <LoadError error={error} onRetry={reload} />;
  if (!d) return <TabSkeleton />;
  const a = d.app;
  const th = d.thresholds;
  const hourly = d.range.key === "today";
  const labelFmt = (l) => (hourly ? new Date(l).toLocaleTimeString("en-IN", { hour: "numeric", timeZone: "Asia/Kolkata" }) : shortDay(l));

  const csvRows = () => [
    { metric: "Overall status", value: d.overall.status },
    ...d.components.map((c) => ({ metric: `Status: ${c.label}`, value: c.status, note: c.reason })),
    { metric: "API requests", value: a.requests },
    { metric: "Successful requests", value: a.successful },
    { metric: "Failed requests", value: a.failed },
    { metric: "4xx rate (%)", value: a.rate4xxPct },
    { metric: "5xx rate (%)", value: a.rate5xxPct },
    { metric: "Average response (ms)", value: a.avgMs },
    { metric: "p50 (ms)", value: a.p50 },
    { metric: "p95 (ms)", value: a.p95 },
    { metric: "p99 (ms)", value: a.p99 },
    { metric: "DB ping (ms)", value: d.database.pingMs },
    { metric: "DB storage (MB)", value: d.database.storageMB },
    { metric: "Failed DB operations", value: d.database.failedOperations },
    { metric: "DB connection errors", value: d.database.connectionErrors },
    ...Object.entries(d.database.collections).map(([k, v]) => ({ metric: `Documents: ${k}`, value: v })),
    { metric: "Sign-ins", value: d.auth.signIns.value },
    { metric: "Failed sign-ins", value: d.auth.failedSignIns.value },
    { metric: "Lockouts", value: d.auth.lockouts.value },
    { metric: "Password resets", value: d.auth.passwordResets.value },
    { metric: "Unauthorized requests (401/403)", value: d.auth.unauthorized.value },
    { metric: "Rate-limited requests (429)", value: d.auth.rateLimited.value },
    { metric: "Suspicious patterns", value: d.auth.suspicious.length },
    { metric: "Service worker failures", value: d.pwaPush.serviceWorkerFailures },
    { metric: "Push subscription failures", value: d.pwaPush.subscribeFailures },
    { metric: "Push service errors", value: d.pwaPush.pushServiceErrors },
    { metric: "Notification dispatches with failures", value: d.pwaPush.dispatchFailures },
    ...d.slowest.map((e) => ({ metric: `Endpoint ${e.route}`, value: e.requests, p95: e.p95, avgMs: e.avgMs, s5xx: e.s5xx })),
    ...d.series.map((x) => ({ metric: `Series ${x.label}`, value: x.requests, s4xx: x.s4xx, s5xx: x.s5xx, p95: x.p95 })),
  ].map((r) => ({ range: d.range.key, from: d.range.startDay, to: d.range.endDay, ...r }));

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-5">
      <TabBar generatedAt={d.generatedAt} loading={loading} onRefresh={reload} csv={{ name: "preptrack-technical-health", rows: csvRows }} />

      <Panel
        title="Status"
        sub={d.overall.partial ? "Some components have too little data to judge; they show Unknown rather than Healthy" : "Every component has data for this period"}
        right={<StatusPill status={d.overall.status} big />}
        tip={`Healthy / Degraded / Critical follow the thresholds in Backend/config/analytics.js (5xx ≥ ${th.errorRate5xx.degraded}% degraded, ≥ ${th.errorRate5xx.critical}% critical; p95 ≥ ${th.p95Ms.degraded} / ${th.p95Ms.critical} ms; DB ping ≥ ${th.dbLatencyMs.degraded} / ${th.dbLatencyMs.critical} ms; storage ≥ ${th.storagePct.degraded} / ${th.storagePct.critical}%; push failures ≥ ${th.pushFailurePct.degraded} / ${th.pushFailurePct.critical}%). Unknown means there isn't enough data.`}
      >
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {d.components.map((c) => (
            <li key={c.key} className="rounded-xl border border-white/[0.06] bg-ink-900 p-3">
              <div className="flex items-center gap-2">
                <span className="flex-1 text-sm font-semibold text-white">{c.label}</span>
                <StatusPill status={c.status} />
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">{c.reason}</p>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-1 text-[11px] leading-relaxed text-zinc-500">
          <p>{d.monitoring.method}</p>
          <p>{d.monitoring.scheduled}</p>
          <p>
            Last scheduled check: {d.monitoring.lastScheduledCheck ? `${dateTime(d.monitoring.lastScheduledCheck.at)} (${d.monitoring.lastScheduledCheck.ok ? "passed" : "failed"}, DB ${d.monitoring.lastScheduledCheck.dbLatencyMs} ms)` : "none yet"} · Last successful check:{" "}
            {d.monitoring.lastDashboardCheck.ok ? `${ago(d.monitoring.lastDashboardCheck.at)} (when this page loaded)` : d.monitoring.lastScheduledCheck?.ok ? dateTime(d.monitoring.lastScheduledCheck.at) : "none"}
          </p>
        </div>
      </Panel>

      <Panel title="API" sub="Requests handled by the server in this period" tip="Successful = 1xx–3xx. Failed = 4xx (client errors, including expired sign-ins) + 5xx (server errors). Percentiles are estimated from a latency histogram.">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Metric label="Requests" value={a.requests} change={a.change?.requests ?? (d.range.key === "all" ? undefined : null)} range={d.range.key} note={`${a.successful} ok · ${a.failed} failed`} />
          <Metric label="4xx rate" value={fmtPct(a.rate4xxPct)} note={`${a.s4xx} (${a.s404} not found)`} empty="No requests" />
          <Metric label="5xx rate" value={fmtPct(a.rate5xxPct)} change={a.change?.rate5xxPct ?? (d.range.key === "all" ? undefined : null)} range={d.range.key} invert note={`${a.s5xx} server errors`} empty="No requests" />
          <Metric label="Average" value={ms(a.avgMs)} note={`slowest ${a.maxMs ?? "—"} ms`} empty="No requests" />
          <Metric label="p50 · p95 · p99" value={a.p95 == null ? null : `${a.p50} · ${a.p95} · ${a.p99}`} note="milliseconds" change={a.change?.p95 ?? (d.range.key === "all" ? undefined : null)} range={d.range.key} invert empty="No requests" />
        </dl>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Requests and errors {hourly ? "per hour" : "per day"}</div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.series} margin={{ left: -20, right: 8, top: 8 }} barGap={0}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" tickFormatter={labelFmt} tick={AXIS} axisLine={false} tickLine={false} minTickGap={20} />
                  <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                  <Tooltip content={<Tip fmt={labelFmt} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Legend formatter={legendText} iconType="square" />
                  <Bar dataKey="requests" name="Requests" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="s5xx" name="5xx" fill={STATUS.critical} radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Response time {hourly ? "per hour" : "per day"}</div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={d.series} margin={{ left: -20, right: 8, top: 8 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" tickFormatter={labelFmt} tick={AXIS} axisLine={false} tickLine={false} minTickGap={20} />
                  <YAxis tick={AXIS} axisLine={false} tickLine={false} />
                  <Tooltip content={<Tip fmt={labelFmt} unit=" ms" />} cursor={{ stroke: "rgba(255,255,255,0.25)" }} />
                  <Legend formatter={legendText} iconType="plainline" />
                  <Line type="monotone" dataKey="avgMs" name="Average" stroke={SERIES.comments} strokeWidth={2} dot={false} connectNulls />
                  <Line type="monotone" dataKey="p95" name="p95" stroke={SERIES.posts} strokeWidth={2} dot={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Slowest endpoints" sub="By p95, endpoints with at least 5 requests">
          {d.slowest.length === 0 ? (
            <EmptyNote>Not enough requests yet.</EmptyNote>
          ) : (
            <ul className="space-y-2 text-sm">
              {d.slowest.map((e) => (
                <li key={e.route} className="flex items-baseline gap-2 border-b border-white/[0.04] pb-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-200" title={e.route}>{e.route}</span>
                  <span className="shrink-0 text-xs tabular-nums text-zinc-400">{e.requests} req</span>
                  <span className="w-20 shrink-0 text-right text-xs font-semibold tabular-nums text-white">p95 {e.p95} ms</span>
                </li>
              ))}
            </ul>
          )}
          {d.failing.length > 0 && (
            <div className="mt-4">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Endpoints with server errors</div>
              <ul className="space-y-1 text-xs">
                {d.failing.map((e) => (
                  <li key={e.route} className="flex gap-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-zinc-300">{e.route}</span>
                    <span className="tabular-nums text-white">{e.s5xx} × 5xx</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title="Database" sub="MongoDB Atlas" tip="Ping is measured when this page loads. Failed operations are database errors logged by the API; connection errors are failed connection attempts, counted once the database is back.">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Metric label="Connection" value={d.database.connected ? "Connected" : "Down"} />
            <Metric label="Ping" value={ms(d.database.pingMs)} />
            <Metric label="Storage" value={d.database.storageMB == null ? null : `${d.database.storageMB} MB`} note={`of ${d.database.limitMB} MB · ${fmtPct(d.database.storagePct) ?? "?"}`} />
            <Metric label="Failed operations" value={d.database.failedOperations} />
            <Metric label="Connection errors" value={d.database.connectionErrors} />
          </dl>
          <div className="mt-3 text-[11px] text-zinc-500">
            Documents: {Object.entries(d.database.collections).map(([k, v]) => `${k} ${v ?? "?"}`).join(" · ")}
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Sign-in and security"
          sub="From the security log and API responses"
          tip={`Suspicious: ≥ ${th.suspicious.failuresPerIpPerHour} failed sign-ins from one address in an hour; ≥ ${th.suspicious.unknownAccountsPerIpPerHour} sign-ins to non-existent roll numbers from one address in an hour; ≥ ${th.suspicious.lockoutsPerAccountPerDay} lockouts of one account in a day. Addresses are shown masked.`}
        >
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Metric label="Successful sign-ins" value={d.auth.signIns.value} change={d.auth.signIns.change} range={d.range.key} />
            <Metric label="Failed sign-ins" value={d.auth.failedSignIns.value} change={d.auth.failedSignIns.change} range={d.range.key} invert />
            <Metric label="Lockouts" value={d.auth.lockouts.value} change={d.auth.lockouts.change} range={d.range.key} invert />
            <Metric label="Password resets" value={d.auth.passwordResets.value} change={d.auth.passwordResets.change} range={d.range.key} />
            <Metric label="Unauthorized (401/403)" value={d.auth.unauthorized.value} change={d.auth.unauthorized.change} range={d.range.key} invert tip="API requests refused because the sign-in was missing, expired or not allowed. Includes expired sessions." />
            <Metric label="Rate-limited (429)" value={d.auth.rateLimited.value} tip={d.auth.rateLimitNote} />
          </dl>
          <div className="mt-3">
            {d.auth.suspicious.length === 0 ? (
              <p className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="h-2 w-2 rounded-full" style={{ background: STATUS.good }} /> No suspicious sign-in patterns in this period.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {d.auth.suspicious.map((s, i) => (
                  <li key={i} className="flex gap-2 rounded-lg border border-white/[0.06] bg-ink-900 px-2.5 py-1.5 text-zinc-300">
                    <span className="h-2 w-2 shrink-0 translate-y-1 rounded-full" style={{ background: STATUS.serious }} />
                    <span className="flex-1">
                      {RULES[s.rule]}: <b className="text-white">{s.count}</b> · {s.ip || s.account} · {s.window}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        <Panel title="App and notification health" sub="Service worker, subscriptions and push services">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Metric label="Service worker failures" value={d.pwaPush.serviceWorkerFailures} tip="Registration failures reported by browsers." />
            <Metric label="Subscription failures" value={d.pwaPush.subscribeFailures} tip="Failed attempts to turn on notifications (browser-side errors + rejected subscribe requests). Students declining the prompt are not failures." />
            <Metric label="Push service errors" value={d.pwaPush.pushServiceErrors} tip="Deliveries the push service rejected with an error other than 404/410 (expired)." />
            <Metric label="Unanswered deliveries" value={d.pwaPush.unansweredDeliveries} tip="Deliveries without an answer from the push service within 8 seconds." />
            <Metric label="Dispatches with failures" value={d.pwaPush.dispatchFailures} note={`of ${d.pwaPush.dispatches} notifications`} />
            <Metric label="Browser errors" value={d.errors.frontend} tip="JavaScript errors reported by students' browsers (sanitised, at most 8 per page load)." />
          </dl>
        </Panel>
      </div>

      <Panel title="Recent errors" sub="Sanitised: no passwords, tokens, keys, connection strings, emails, roll numbers or stack traces" right={<span className="text-xs text-zinc-500">{d.errors.total} in this period</span>}>
        <ErrorLog rows={d.errors.recent} />
      </Panel>

      {/* existing panels, unchanged */}
      {overview && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Security" sub="Sign-ins and passwords (fixed windows)">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Metric label="Failed sign-ins" value={overview.security.failed7} note="7 days" />
              <Metric label="Lockouts" value={overview.security.locks30} note="30 days" />
              <Metric label="Password resets" value={overview.security.resets30} note="30 days" />
              <Metric label="Locked now" value={overview.security.lockedNow} note="accounts" />
              <Metric label="Must change password" value={overview.security.mustChange} note="after a CR reset" />
            </dl>
          </Panel>
          <Panel title="Database storage" sub="MongoDB Atlas free tier">
            <div className="font-display text-2xl font-bold text-white">
              {overview.storage.usedMB} <span className="text-sm font-normal text-zinc-400">of {overview.storage.limitMB} MB</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(1, Math.min(100, (overview.storage.usedMB / overview.storage.limitMB) * 100))}%`, background: overview.storage.usedMB / overview.storage.limitMB > 0.8 ? STATUS.critical : ACCENT }}
              />
            </div>
            <p className="mt-2 text-xs text-zinc-500">Uploaded files live in Vercel Blob and don't count here.</p>
          </Panel>
        </div>
      )}
      <p className="flex items-center gap-1 text-[11px] text-zinc-500">
        Thresholds are configurable in the backend's environment <InfoTip text="TARGET_CLASS_SIZE, HEALTH_* and SUSPICIOUS_* variables (see Backend/.env.example). Defaults are documented in Backend/config/analytics.js." />
      </p>
    </motion.div>
  );
}
