import React from "react";
import { motion } from "framer-motion";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Skeleton from "../ui/Skeleton.jsx";
import { container } from "../ui/motion.js";
import { ACCENT, AXIS, CATEGORICAL, GRID, SERIES, STATUS, ago, dateTime, fmtPct, shortDay, useAnalytics } from "./theme.js";
import { EmptyNote, LoadError, Metric, Panel, StatusBar, TabBar, Tip } from "./ui.jsx";

// PWA installations and push notifications

const legendText = (v) => <span className="text-xs text-zinc-300">{v}</span>;

export default function AdoptionTab({ range }) {
  const { data: d, error, loading, reload } = useAnalytics("adoption", range);
  if (error && !d) return <LoadError error={error} onRetry={reload} />;
  if (!d) return <TabSkeleton />;
  const { pwa, push } = d;

  const csvRows = () => [
    { section: "PWA", metric: "Students with a detected installation", value: pwa.uniqueStudents },
    { section: "PWA", metric: "Students with a confirmed install event", value: pwa.confirmedStudents },
    { section: "PWA", metric: "Detected installed devices", value: pwa.devices },
    { section: "PWA", metric: "Adoption among registered students (%)", value: pwa.adoptionRegisteredPct },
    { section: "PWA", metric: `Adoption across the class of ${d.targetClassSize} (%)`, value: pwa.adoptionClassPct },
    { section: "PWA", metric: "New installations today", value: pwa.newToday },
    { section: "PWA", metric: "New installations this week", value: pwa.newThisWeek },
    { section: "PWA", metric: "PWA active students today", value: pwa.activeToday },
    { section: "PWA", metric: "PWA active students this week", value: pwa.activeThisWeek },
    ...Object.entries(pwa.platforms).map(([k, v]) => ({ section: "PWA platform", metric: k, value: v })),
    { section: "Push", metric: "Subscribed students", value: push.uniqueStudents },
    { section: "Push", metric: "Active device subscriptions", value: push.devices },
    { section: "Push", metric: "Verified in the last 7 days", value: push.recentlyVerified },
    ...Object.entries(push.permission).map(([k, v]) => ({ section: "Push permission (devices)", metric: k, value: v })),
    ...Object.entries(push.ended).map(([k, v]) => ({ section: "Push ended subscriptions", metric: k, value: v })),
    { section: "Push delivery", metric: "Notifications sent", value: push.delivery.notifications },
    { section: "Push delivery", metric: "Device deliveries attempted", value: push.delivery.attempted },
    { section: "Push delivery", metric: "Accepted by push services", value: push.delivery.accepted },
    { section: "Push delivery", metric: "Acceptance rate (%)", value: push.delivery.acceptancePct },
    { section: "Push delivery", metric: "Clicks (distinct devices)", value: push.delivery.clicks },
    { section: "Push delivery", metric: "Click-through rate (%)", value: push.delivery.ctrPct },
    ...pwa.series.map((x) => ({ section: "PWA growth", metric: x.day, value: x.total, newStudents: x.added, activeStudents: x.activeStudents })),
    ...push.history.map((x) => ({ section: "Notification history", metric: x.day, notifications: x.notifications, attempted: x.attempted, accepted: x.accepted, clicks: x.clicks })),
  ].map((r) => ({ range: d.range.key, from: d.range.startDay, to: d.range.endDay, ...r }));

  const platformParts = [
    { label: "Android", n: pwa.platforms.android || 0, color: CATEGORICAL[0] },
    { label: "iPhone / iPad", n: pwa.platforms.ios || 0, color: CATEGORICAL[1] },
    { label: "Desktop", n: pwa.platforms.desktop || 0, color: CATEGORICAL[2] },
    { label: "Other", n: pwa.platforms.other || 0, color: CATEGORICAL[3] },
  ];

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-5">
      <TabBar generatedAt={d.generatedAt} loading={loading} onRefresh={reload} csv={{ name: "preptrack-pwa-notifications", rows: csvRows }} />

      {/* ---------------- PWA ---------------- */}
      <Panel
        title="Installed app (PWA)"
        sub={`${d.registered} registered students · class of ${d.targetClassSize}`}
        tip="Confirmed: the browser fired its 'appinstalled' event. Inferred: PrepTrack was opened in standalone (app) mode, which only happens when it is installed. Browsers don't report uninstalls, so these are detected installations, not a live count of apps on phones."
      >
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Metric label="Students with the app" value={pwa.uniqueStudents} note={`${pwa.confirmedStudents} confirmed · ${pwa.inferredOnlyStudents} inferred only`} tip="Distinct students with at least one device where an installation was detected. A student with a phone and a laptop counts once." />
          <Metric label="Installed devices" value={pwa.devices} note={`${pwa.confirmedDevices} confirmed · ${pwa.inferredDevices} inferred${pwa.recoveredFromPushLabels ? ` (${pwa.recoveredFromPushLabels} from old notification records)` : ""}`} tip="Browser + device pairs with a detected installation. One phone used from two browsers counts as two." />
          <Metric label="Adoption (registered)" value={fmtPct(pwa.adoptionRegisteredPct)} note="of students who signed up" tip="Students with the app ÷ registered students (CRs included, owner excluded)." />
          <Metric label={`Adoption (class of ${d.targetClassSize})`} value={fmtPct(pwa.adoptionClassPct)} note="of the whole class" tip="Students with the app ÷ the configured class size (TARGET_CLASS_SIZE)." />
          <Metric label="New installs" value={pwa.newInRange.value} change={pwa.newInRange.change} range={d.range.key} note={`${pwa.newToday} today · ${pwa.newThisWeek} this week`} tip="Devices whose first installation evidence (install event or first standalone launch) falls in the period." />
          <Metric label="Students using the app" value={pwa.activeInRange.value} change={pwa.activeInRange.change} range={d.range.key} note={`${pwa.activeToday} today · ${pwa.activeThisWeek} this week`} tip="Distinct students who opened PrepTrack in standalone (installed app) mode on at least one day of the period." />
          <Metric label="App vs browser (30 days)" value={pwa.usage30.appDays + pwa.usage30.browserOnlyDays ? fmtPct(Math.round((pwa.usage30.appDays / (pwa.usage30.appDays + pwa.usage30.browserOnlyDays)) * 1000) / 10) : null} note={`${pwa.usage30.appDays} student-days in the app · ${pwa.usage30.browserOnlyDays} browser only`} tip="Share of active student-days (last 30 days) on which the student opened the installed app at least once." />
          <Metric label="Last app activity" value={pwa.lastActivityAt ? ago(pwa.lastActivityAt) : null} note={pwa.lastActivityAt ? dateTime(pwa.lastActivityAt) : undefined} empty="No standalone launch reported yet" />
        </dl>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Installation growth" sub="Students with a detected installation (cumulative) and students using the app each day">
          {pwa.uniqueStudents === 0 && !pwa.series.some((x) => x.activeStudents) ? (
            <EmptyNote>No installation detected yet. Detection starts when students open the updated app; nobody has to reinstall.</EmptyNote>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pwa.series} margin={{ left: -20, right: 8, top: 8 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                  <Tooltip content={<Tip fmt={shortDay} />} cursor={{ stroke: "rgba(255,255,255,0.25)" }} />
                  <Legend formatter={legendText} iconType="plainline" />
                  <Line type="stepAfter" dataKey="total" name="Students with the app" stroke={SERIES.posts} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="activeStudents" name="Used the app that day" stroke={SERIES.comments} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title="Platforms" sub="Installed devices by platform">
          <StatusBar parts={platformParts} />
          {Object.keys(pwa.browsers).length > 0 && (
            <p className="mt-3 text-xs text-zinc-500">
              Browsers: {Object.entries(pwa.browsers).map(([b, n]) => `${b} ${n}`).join(" · ")}
            </p>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
            {pwa.devicesReporting} device{pwa.devicesReporting === 1 ? " has" : "s have"} reported so far. iPhones can't fire an install event, so iOS installs are always inferred from standalone launches. Uninstalls aren't visible to the browser.
          </p>
        </Panel>
      </div>

      {/* ---------------- Notifications ---------------- */}
      <Panel
        title="Notifications"
        sub={push.configured ? "Web Push subscriptions on students' devices" : "Push is not configured on the server (VAPID keys missing)"}
        tip="A subscription is a device that agreed to receive PrepTrack notifications. Student counts are distinct students; one student can have several devices."
      >
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Metric label="Subscribed students" value={push.uniqueStudents} note={`${push.devices} active device subscription${push.devices === 1 ? "" : "s"}`} tip="Distinct students with at least one active subscription (not unsubscribed, signed out, expired or revoked)." />
          <Metric label="Recently verified" value={push.recentlyVerified} note={`of ${push.devices} confirmed by the device in 7 days${push.neverVerified ? ` · ${push.neverVerified} never` : ""}`} tip="Active subscriptions whose device confirmed, in the last 7 days, that it still holds the subscription (checked when the app opens)." />
          <Metric label="Adoption (registered)" value={fmtPct(push.adoptionRegisteredPct)} tip="Subscribed students ÷ registered students." />
          <Metric label={`Reach (class of ${d.targetClassSize})`} value={fmtPct(push.reachClassPct)} tip="Subscribed students ÷ the configured class size: how much of the whole class a notification can reach." />
          <Metric label="New subscriptions" value={push.newInRange.value} change={push.newInRange.change} range={d.range.key} note={`${push.newToday} today · ${push.newThisWeek} this week`} tip="Devices that subscribed for the first time in the period." />
          <Metric label="Expired / invalid" value={push.ended.expired + push.ended.revoked} note={`${push.ended.expired} expired (404/410) · ${push.ended.revoked} permission blocked · ${push.withFailures} with send errors`} tip="Expired: the push service said the subscription no longer exists; it is kept for analytics and never sent to again. Blocked: the browser reports the permission was revoked." />
          <Metric label="Turned off" value={push.ended.unsubscribed} note={`${push.ended.signed_out} signed out on the device`} tip="Unsubscribed: the student switched notifications off. Signed out: the student logged out on that device (they come back on at the next sign-in)." />
          <Metric label="Permission granted" value={push.permissionStudentsGranted} note="students with a device that allows notifications" />
        </dl>
        <div className="mt-4">
          <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Notification permission by device</div>
          <StatusBar
            parts={[
              { label: "Granted", n: push.permission.granted, color: STATUS.good },
              { label: "Denied", n: push.permission.denied, color: STATUS.critical },
              { label: "Not asked yet", n: push.permission.default, color: STATUS.warning },
              { label: "Unsupported / unknown", n: (push.permission.unsupported || 0) + (push.permission.unknown || 0), color: STATUS.neutral },
            ]}
          />
          {push.subscriptionsWithoutDeviceReport > 0 && (
            <p className="mt-2 text-[11px] text-zinc-500">{push.subscriptionsWithoutDeviceReport} active subscription{push.subscriptionsWithoutDeviceReport === 1 ? " is" : "s are"} from devices that haven't reported their permission yet (they report the next time the app opens there).</p>
          )}
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Delivery and clicks"
          sub={push.trackingSince ? `Tracked since ${dateTime(push.trackingSince)}` : "Recorded from the next notification sent"}
          tip="Accepted means the push service (Google, Mozilla, Apple) took the message. Browsers don't confirm that a notification was shown, so delivery to the device can't be verified. Click-through rate = distinct devices that tapped ÷ deliveries accepted by push services, for notifications sent in the period."
        >
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Metric label="Notifications sent" value={push.delivery.notifications} change={push.deliveryChange?.notifications ?? (d.range.key === "all" ? undefined : null)} range={d.range.key} note={`${push.delivery.attempted} device deliveries tried`} />
            <Metric label="Accepted by push service" value={fmtPct(push.delivery.acceptancePct)} note={`${push.delivery.accepted} of ${push.delivery.attempted}`} empty="Nothing sent in this period" />
            <Metric label="Failed" value={fmtPct(push.delivery.failurePct)} note={`${push.delivery.failed} errors · ${push.delivery.expired} expired · ${push.delivery.timedOut} no answer in 8 s`} empty="Nothing sent in this period" invert />
            <Metric label="Clicks" value={push.delivery.clicks} change={push.deliveryChange?.clicks ?? (d.range.key === "all" ? undefined : null)} range={d.range.key} note="distinct devices" />
            <Metric label="Click-through rate" value={fmtPct(push.delivery.ctrPct)} note="clicks ÷ accepted deliveries" empty="No accepted deliveries yet" />
            <Metric label="By kind" value={Object.keys(push.byKind).length || null} note={Object.entries(push.byKind).map(([k, n]) => `${k} ${n}`).join(" · ") || undefined} empty="—" />
          </dl>
        </Panel>

        <Panel title="Notification engagement" sub="Per day: device deliveries accepted, and taps">
          {push.history.every((x) => !x.attempted && !x.clicks) ? (
            <EmptyNote>No notifications to students in this window yet.</EmptyNote>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={push.history} margin={{ left: -20, right: 8, top: 8 }} barGap={2}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                  <Tooltip content={<Tip fmt={shortDay} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Legend formatter={legendText} iconType="square" />
                  <Bar dataKey="accepted" name="Accepted deliveries" fill={SERIES.posts} radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="clicks" name="Clicks" fill={SERIES.comments} radius={[4, 4, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Subscription growth" sub="Students who ever subscribed (cumulative), and devices subscribing for the first time each day">
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={push.growth} margin={{ left: -20, right: 8, top: 8 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
              <Tooltip content={<Tip fmt={shortDay} />} cursor={{ stroke: "rgba(255,255,255,0.25)" }} />
              <Legend formatter={legendText} iconType="plainline" />
              <Line type="stepAfter" dataKey="total" name="Students (ever subscribed)" stroke={ACCENT} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="newDevices" name="New device subscriptions" stroke={SERIES.comments} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </motion.div>
  );
}

export function TabSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10" />
      <Skeleton className="h-48" />
      <Skeleton className="h-64" />
    </div>
  );
}
