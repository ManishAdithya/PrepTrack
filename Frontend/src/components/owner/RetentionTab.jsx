import React, { useState } from "react";
import { motion } from "framer-motion";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Segmented from "../ui/Segmented.jsx";
import { container } from "../ui/motion.js";
import { ACCENT, AXIS, GRID, SERIES, dateTime, fmtPct, shortDay, useAnalytics } from "./theme.js";
import { EmptyNote, InfoTip, LoadError, Metric, Panel, TabBar, Tip } from "./ui.jsx";
import { TabSkeleton } from "./AdoptionTab.jsx";
import { ScrollTable } from "../ui/ScrollRow.jsx";

const legendText = (v) => <span className="text-xs text-zinc-300">{v}</span>;

// one hue (brand yellow), light -> strong with the retention value; text stays in text ink
const heat = (v) => (v === null || v === undefined ? "transparent" : `rgba(255, 178, 112, ${0.08 + (Math.min(v, 100) / 100) * 0.62})`);

function CohortHeatmap({ table, checkpoints, mode }) {
  if (!table.cohorts.length) return <EmptyNote>No registrations yet.</EmptyNote>;
  return (
    <ScrollTable>
      <table className="w-full min-w-[560px] border-separate border-spacing-[2px] text-sm">
        <thead className="text-[11px] uppercase tracking-wider text-zinc-500">
          <tr>
            <th className="px-2 py-1.5 text-left font-semibold">{table.groupBy === "day" ? "Registered on" : "Week of"}</th>
            <th className="px-2 py-1.5 text-right font-semibold">Students</th>
            {checkpoints.map((n) => (
              <th key={n} className="px-2 py-1.5 text-center font-semibold">
                Day {n}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.cohorts.map((c) => (
            <tr key={c.cohort}>
              <td className="whitespace-nowrap px-2 py-2 text-zinc-200">{shortDay(c.cohort)}</td>
              <td className="px-2 py-2 text-right tabular-nums text-zinc-300">{c.size}</td>
              {checkpoints.map((n) => {
                const cell = c.cells[n];
                const v = cell[mode];
                return (
                  <td
                    key={n}
                    className="rounded px-2 py-2 text-center tabular-nums"
                    style={{ background: heat(v) }}
                    title={
                      v === null
                        ? `Not enough data: available from ${shortDay(cell.availableOn)}`
                        : `${mode === "exact" ? cell.returnedExact : cell.returnedRolling} of ${c.size} students${cell.partial ? " (lower bound: before daily tracking began)" : ""}`
                    }
                  >
                    {v === null ? <span className="text-[11px] text-zinc-600">Not enough data</span> : <span className="font-semibold text-white">{cell.partial ? "≥" : ""}{fmtPct(v)}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="border-t border-white/15">
            <td className="px-2 py-2 font-semibold text-zinc-300">All eligible</td>
            <td />
            {checkpoints.map((n) => {
              const o = table.overall[n];
              const v = o[mode];
              return (
                <td key={n} className="px-2 py-2 text-center tabular-nums" title={`${o.eligible} students have reached day ${n}`}>
                  {v === null ? <span className="text-[11px] text-zinc-600">Not enough data</span> : <span className="font-semibold text-white">{o.partial ? "≥" : ""}{fmtPct(v)}</span>}
                  <div className="text-[10px] text-zinc-500">n={o.eligible}</div>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </ScrollTable>
  );
}

export default function RetentionTab({ range }) {
  const [cohort, setCohort] = useState("week");
  const [mode, setMode] = useState("exact");
  const [kind, setKind] = useState("all");
  const { data: d, error, loading, reload } = useAnalytics("retention", range, `&cohort=${cohort}`);
  if (error && !d) return <LoadError error={error} onRetry={reload} />;
  if (!d) return <TabSkeleton />;
  const table = kind === "all" ? d.cohorts : d.cohortsMeaningful;
  const p = d.period;

  const csvRows = () => [
    { metric: "Registered students", value: d.registered },
    { metric: "DAU", value: d.stickiness.dau },
    { metric: "WAU", value: d.stickiness.wau },
    { metric: "MAU", value: d.stickiness.mau },
    { metric: "DAU/WAU (%)", value: d.stickiness.dauWau },
    { metric: "DAU/MAU (%)", value: d.stickiness.dauMau },
    { metric: "Meaningful DAU", value: d.stickinessMeaningful.dau },
    { metric: "Meaningful WAU", value: d.stickinessMeaningful.wau },
    { metric: "Meaningful MAU", value: d.stickinessMeaningful.mau },
    { metric: "Weekly returning rate (%)", value: d.weeklyReturning.rate },
    ...Object.entries(p).map(([k, v]) => ({ metric: `Period: ${k}`, value: v.value, previous: v.previous, changePct: v.change })),
    ...Object.entries(d.inactivity).map(([k, v]) => ({ metric: k === "never" ? "Never active" : `Inactive ${k}+ days`, value: v })),
    ...d.frequency.map((f) => ({ metric: `Active ${f.label} in 30 days`, value: f.students })),
    ...["cohorts", "cohortsMeaningful"].flatMap((key) =>
      d[key].cohorts.map((c) => ({
        metric: `${key === "cohorts" ? "Retention" : "Meaningful retention"} cohort ${c.cohort}`,
        value: c.size,
        ...Object.fromEntries(d.checkpoints.flatMap((n) => [[`day${n}_exact`, c.cells[n].exact], [`day${n}_rolling`, c.cells[n].rolling]])),
      }))
    ),
    ...d.trend.map((t) => ({ metric: `Daily ${t.day}`, value: t.active, newStudents: t.newStudents, returning: t.returning, meaningful: t.meaningful })),
  ].map((r) => ({ range: d.range.key, from: d.range.startDay, to: d.range.endDay, ...r }));

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-5">
      <TabBar generatedAt={d.generatedAt} loading={loading} onRefresh={reload} csv={{ name: "preptrack-retention", rows: csvRows }} />

      <Panel title="Active students" sub={`${d.registered} registered (CRs included, owner excluded) · day boundaries in India time`} tip={d.definitions.active}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Metric label="DAU" value={d.stickiness.dau} note={`${d.stickinessMeaningful.dau} did something meaningful`} tip="Distinct students active today." />
          <Metric label="WAU" value={d.stickiness.wau} note={`${d.stickinessMeaningful.wau} meaningful`} tip="Distinct students active in the last 7 days, today included." />
          <Metric label="MAU" value={d.stickiness.mau} note={`${d.stickinessMeaningful.mau} meaningful`} tip="Distinct students active in the last 30 days, today included." />
          <Metric label="DAU / WAU" value={fmtPct(d.stickiness.dauWau)} tip="Today's active students ÷ this week's. Higher means students come back more days of the week." />
          <Metric label="DAU / MAU" value={fmtPct(d.stickiness.dauMau)} tip="Today's active students ÷ this month's." />
          <Metric label="Weekly returning" value={fmtPct(d.weeklyReturning.rate)} note={`${d.weeklyReturning.returned} of ${d.weeklyReturning.previousWeekActive} came back`} tip="Of the students active 8–14 days ago, the share also active in the last 7 days." />
        </dl>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Metric label="Active in period" value={p.active.value} change={p.active.change} range={d.range.key} />
          <Metric label="Newly active" value={p.newlyActive.value} change={p.newlyActive.change} range={d.range.key} tip="Students whose first ever active day falls in the period (usually the registration day)." />
          <Metric label="Returning" value={p.returning.value} change={p.returning.change} range={d.range.key} tip="Active in the period and also active on an earlier day: genuine returning use, not registration." />
          <Metric label="Reactivated" value={p.reactivated.value} change={p.reactivated.change} range={d.range.key} tip={d.definitions.reactivated} />
          <Metric label="Meaningfully engaged" value={p.meaningful.value} change={p.meaningful.change} range={d.range.key} tip={d.definitions.meaningful} />
          <Metric label="Beyond registration day" value={p.beyondRegistration.value} change={p.beyondRegistration.change} range={d.range.key} tip="Active on at least one day of the period other than the day they registered." />
        </dl>
      </Panel>

      <Panel
        title="Cohort retention"
        sub="Share of each registration cohort active N days after registering"
        tip={`${d.definitions.exact} ${d.definitions.rolling} ${d.definitions.eligibility}`}
        right={
          <div className="flex flex-wrap gap-2">
            <Segmented size="sm" value={kind} onChange={setKind} options={[{ value: "all", label: "Any activity" }, { value: "meaningful", label: "Meaningful" }]} />
            <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: "exact", label: "Exact day" }, { value: "rolling", label: "Rolling" }]} />
            <Segmented size="sm" value={cohort} onChange={setCohort} options={[{ value: "week", label: "By week" }, { value: "day", label: "By day" }]} />
          </div>
        }
      >
        <CohortHeatmap table={table} checkpoints={d.checkpoints} mode={mode} />
        <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
          {mode === "exact" ? d.definitions.exact : d.definitions.rolling} {d.definitions.eligibility}
          {d.evidenceSince && ` Daily activity rows exist from ${shortDay(d.evidenceSince)}. ${d.definitions.partial}`}
        </p>
        {d.backfill && (
          <p className="mt-1 text-[11px] text-zinc-500">
            History recovered {dateTime(d.backfill.at)} from {d.backfill.sources.signIns} sign-ins, {d.backfill.sources.activityRows} daily activity rows, {d.backfill.sources.uploads} uploads,{" "}
            {d.backfill.sources.forumQuestions} forum threads and {d.backfill.sources.feedback} feedback messages. Nothing was invented.
          </p>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Daily active students" sub="New (first ever active day) vs returning, and meaningful actions">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.trend} margin={{ left: -20, right: 8, top: 8 }} barGap={0}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                <Tooltip content={<Tip fmt={shortDay} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                <Legend formatter={legendText} iconType="square" />
                <Bar dataKey="returning" name="Returning" stackId="a" fill={SERIES.posts} maxBarSize={22} />
                <Bar dataKey="newStudents" name="New" stackId="a" fill={SERIES.comments} radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Meaningful engagement" sub="Students who did a meaningful academic action each day">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.trend} margin={{ left: -20, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="meaningFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={ACCENT} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                <Tooltip content={<Tip fmt={shortDay} />} cursor={{ stroke: "rgba(255,255,255,0.25)" }} />
                <Area type="monotone" dataKey="meaningful" name="Meaningful actions" stroke={ACCENT} strokeWidth={2} fill="url(#meaningFill)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="How often students come" sub="Active days in the last 30 days" className="lg:col-span-2">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.frequency.map((f, i) => ({ ...f, meaningful: d.frequencyMeaningful[i].students }))} margin={{ left: -20, right: 8, top: 8 }} barGap={2}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                <Tooltip content={<Tip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                <Legend formatter={legendText} iconType="square" />
                <Bar dataKey="students" name="Any activity" fill={SERIES.posts} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="meaningful" name="Meaningful days" fill={SERIES.comments} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Inactive students" sub="Days since their last activity" tip="Registered students whose most recent active day is at least this many days ago. 'Never active' have no recorded activity at all.">
          <dl className="grid grid-cols-2 gap-3">
            {[3, 7, 14, 30].map((n) => (
              <Metric key={n} label={`${n}+ days`} value={d.inactivity[n]} />
            ))}
          </dl>
          <p className="mt-3 text-xs text-zinc-500">{d.inactivity.never} registered student{d.inactivity.never === 1 ? " has" : "s have"} no recorded activity.</p>
        </Panel>
      </div>

      <Panel title="CRs" sub="CRs are included in every student number above; their own figures are here" tip="CR work: reviewing uploads, managing exams, subjects, announcements and the class list.">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="CRs" value={d.cr.count} />
          <Metric label="CRs active in period" value={d.cr.activeInRange} />
          <Metric label="CR work actions" value={d.cr.crWorkInRange} note="in the period" />
          <Metric label="CR WAU" value={d.cr.stickiness.wau} />
        </dl>
      </Panel>
      <p className="flex items-center gap-1 text-[11px] text-zinc-500">
        Definitions <InfoTip text={Object.values(d.definitions).join(" ")} />
      </p>
    </motion.div>
  );
}
