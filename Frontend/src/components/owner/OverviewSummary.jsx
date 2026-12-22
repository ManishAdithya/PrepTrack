import React from "react";
import { motion } from "framer-motion";
import { container } from "../ui/motion.js";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Skeleton from "../ui/Skeleton.jsx";
import { AXIS, GRID, SERIES, fmtPct, shortDay, useAnalytics } from "./theme.js";
import { LoadError, Metric, Panel, TabBar, Tip } from "./ui.jsx";
import { ScrollTable } from "../ui/ScrollRow.jsx";

const legendText = (v) => <span className="text-xs text-zinc-300">{v}</span>;

// The Overview tab's range-aware numbers: activity, content and adoption, each against the previous period,
// with the semester-start baseline for reference.
export default function OverviewSummary({ range }) {
  const { data: d, error, loading, reload } = useAnalytics("summary", range);
  if (error && !d) return <LoadError error={error} onRetry={reload} />;
  if (!d) return <Skeleton className="h-72" />;
  const b = d.baseline;
  const rows = () => [
    { metric: "Registered students", value: d.registered.total, baseline: b.registered },
    { metric: `Registered of class of ${d.targetClassSize} (%)`, value: d.registered.ofClassPct },
    { metric: "New registrations", value: d.registered.newInRange.value, previous: d.registered.newInRange.previous },
    { metric: "Active students", value: d.active.value, previous: d.active.previous },
    { metric: "Meaningfully engaged", value: d.meaningful.value, previous: d.meaningful.previous },
    { metric: "Returning students", value: d.returning.value, previous: d.returning.previous },
    { metric: "DAU", value: d.stickiness.dau, baseline: b.dau },
    { metric: "WAU", value: d.stickiness.wau, baseline: b.wau },
    { metric: "MAU", value: d.stickiness.mau },
    { metric: "Uploads", value: d.uploads.value, previous: d.uploads.previous, baseline: b.uploads },
    { metric: "Forum questions", value: d.forumQuestions.value, previous: d.forumQuestions.previous },
    { metric: "Forum replies", value: d.forumReplies.value, previous: d.forumReplies.previous },
    { metric: "Feedback", value: d.feedback.value, previous: d.feedback.previous },
    { metric: "Subjects", value: d.subjects, baseline: b.subjects },
    { metric: "Students with the app (PWA)", value: d.pwaStudents },
    { metric: "Students with notifications", value: d.pushStudents },
    ...d.trend.map((t) => ({ metric: `Daily ${t.day}`, value: t.active, newStudents: t.newStudents, returning: t.returning, meaningful: t.meaningful })),
  ].map((r) => ({ range: d.range.key, from: d.range.startDay, to: d.range.endDay, ...r }));

  return (
    // its own animation container: it mounts after the tab's entrance animation has run
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-5">
      <TabBar generatedAt={d.generatedAt} loading={loading} onRefresh={reload} csv={{ name: "preptrack-overview", rows }} />
      <Panel
        title="This period"
        sub={`${d.range.startDay === d.range.endDay ? shortDay(d.range.startDay) : `${shortDay(d.range.startDay)} – ${shortDay(d.range.endDay)}`} · CRs included, owner excluded`}
        tip="Active: seen on PrepTrack that day (opened the app signed in, signed in, or any action). Meaningful: opened a material, uploaded, voted, reported, asked or replied in the forum, read an announcement, sent feedback or did CR work. Returning: active in the period and on an earlier day."
      >
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Metric label="Active students" value={d.active.value} change={d.active.change} range={d.range.key} note={`${d.newlyActive.value} new · ${d.returning.value} returning`} />
          <Metric label="Meaningfully engaged" value={d.meaningful.value} change={d.meaningful.change} range={d.range.key} />
          <Metric label="New registrations" value={d.registered.newInRange.value} change={d.registered.newInRange.change} range={d.range.key} note={`${d.registered.total} registered · ${fmtPct(d.registered.ofClassPct)} of ${d.targetClassSize}`} />
          <Metric label="DAU · WAU · MAU" value={`${d.stickiness.dau} · ${d.stickiness.wau} · ${d.stickiness.mau}`} note={`DAU/MAU ${fmtPct(d.stickiness.dauMau) ?? "—"}`} />
          <Metric label="Uploads" value={d.uploads.value} change={d.uploads.change} range={d.range.key} />
          <Metric label="Forum" value={d.forumQuestions.value} change={d.forumQuestions.change} range={d.range.key} note={`questions · ${d.forumReplies.value} replies`} />
          <Metric label="Feedback" value={d.feedback.value} change={d.feedback.change} range={d.range.key} />
          <Metric label="App · notifications" value={`${d.pwaStudents} · ${d.pushStudents}`} note="students with the PWA · with notifications on" />
        </dl>
        <div className="mt-4 h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.trend} margin={{ left: -20, right: 8, top: 8 }}>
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

      <Panel title="Semester-start reference" sub={`${b.label} · reporting reference only, never stored as events`} tip={`PrepTrack was deployed on ${shortDay(d.launch.deployed)} (soft launch); the semester began ${shortDay(d.launch.semesterStart)}. The figures below were recorded by hand on that day.`}>
        <ScrollTable>
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="pb-2 font-semibold">Metric</th>
                <th className="pb-2 text-right font-semibold">30 Nov</th>
                <th className="pb-2 text-right font-semibold">Now</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Registered students", b.registered, d.registered.total],
                ["DAU", b.dau, d.stickiness.dau],
                ["WAU", b.wau, d.stickiness.wau],
                ["Resource uploads", b.uploads, d.uploadsTotal],
                ["Subjects", b.subjects, d.subjects],
              ].map(([label, then, now]) => (
                <tr key={label} className="border-t border-white/[0.06]">
                  <td className="py-2 text-zinc-300">{label}</td>
                  <td className="py-2 text-right tabular-nums text-zinc-400">{then}</td>
                  <td className="py-2 text-right font-semibold tabular-nums text-white">{now ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </Panel>
    </motion.div>
  );
}
