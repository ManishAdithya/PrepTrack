import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, Eye, EyeOff, Film, Rocket, RotateCcw, Save, Sparkles } from "lucide-react";
import API from "../../api";
import { container } from "../ui/motion.js";
import Skeleton from "../ui/Skeleton.jsx";
import Segmented from "../ui/Segmented.jsx";
import { useToast } from "../ui/Toast.jsx";
import { ACCENT, AXIS, GRID, SERIES, STATUS, dateTime, shortDay } from "./theme.js";
import { EmptyNote, LoadError, Metric, Panel, TabBar, Tip } from "./ui.jsx";

const PyqLensSection = lazy(() => import("../pyqlens/PyqLensSection.jsx"));

// What students see right now, in words
const STATE_LOOK = {
  hint: { label: "Small hint", color: ACCENT, note: "A small “teaser reveal coming soon” card at the very top of the dashboard. No features, date or video are shown." },
  teaser: { label: "Full teaser with countdown", color: STATUS.good, note: "Before 25 Jan 2027, 12:00 AM IST students see the countdown, what to expect and Contribute PYQs." },
  launching: { label: "Launching shortly", color: STATUS.warning, note: "The launch time has passed but PYQ Lens isn't released, so students see “launching shortly”." },
  live: { label: "Live", color: "#4ade80", note: "Released and past the launch time: students see the live PYQ Lens card." },
  hidden: { label: "Hidden", color: STATUS.neutral, note: "The teaser is hidden; students see nothing until it is released after launch." },
};

const EVENT_LABEL = {
  hint_impression: "Hint seen",
  teaser_impression: "Teaser seen",
  video_play: "Video played",
  video_complete: "Video watched to the end",
  contribute_click: "Contribute PYQs tapped",
  contribute_upload: "PYQ uploaded from the teaser",
  launch_view: "Launch card seen",
};

const legendText = (v) => <span className="text-xs text-zinc-300">{v}</span>;
const rate = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : null);

function Toggle({ on, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${on ? "border-accent bg-accent" : "border-white/15 bg-ink-900"}`}
    >
      <span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full transition-all ${on ? "left-[22px] bg-black" : "left-0.5 bg-zinc-400"}`} />
    </button>
  );
}

export default function PyqLensTab() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [preview, setPreview] = useState("hint");

  const apply = (data) => {
    setD(data);
    setVideoUrl(data.config.videoUrl);
    setPosterUrl(data.config.posterUrl);
    setError(null);
  };
  const load = useCallback(() => {
    setLoading(true);
    API.get("/owner/pyq-lens")
      .then(({ data }) => apply(data))
      .catch((e) => setError(e.response?.data?.message || "Couldn't load PYQ Lens settings."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const save = async (body, done) => {
    setSaving(true);
    try {
      const { data } = await API.put("/owner/pyq-lens", body);
      apply(data);
      toast({ type: "success", title: done });
    } catch (e) {
      toast({ type: "error", title: e.response?.data?.message || "Couldn't save" });
    } finally {
      setSaving(false);
      setConfirmRelease(false);
    }
  };

  if (error && !d) return <LoadError error={error} onRetry={load} />;
  if (!d) return <Skeleton className="h-72" />;

  const c = d.config;
  const look = STATE_LOOK[d.studentState] || STATE_LOOK.teaser;
  const launch = new Date(d.launchAt);
  const beforeLaunch = Date.parse(d.serverNow) < launch.getTime();
  const ev = Object.fromEntries(d.analytics.events.map((e) => [e.event, e]));
  const a = d.analytics;
  const k = d.contributions;
  const videoDirty = videoUrl !== c.videoUrl || posterUrl !== c.posterUrl;

  const csvRows = () => [
    ...a.events.map((e) => ({ metric: EVENT_LABEL[e.event] || e.event, total: e.total, uniqueStudents: e.unique, today: e.today })),
    { metric: "Students reached (any teaser interaction)", uniqueStudents: a.reachedStudents },
    { metric: "PYQ uploads, all time", total: k.allTime },
    { metric: "PYQ uploads since the teaser appeared", total: k.sinceTeaser ?? "", uniqueStudents: k.contributorsSinceTeaser ?? "" },
    ...a.trend.map((t) => ({ metric: `Daily ${t.day}`, viewers: t.viewers, impressions: t.impressions, plays: t.plays, contributeClicks: t.contributeClicks })),
  ];

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-5">
      <TabBar generatedAt={d.generatedAt} loading={loading} onRefresh={load} csv={{ name: "preptrack-pyq-lens", rows: csvRows }} />

      <Panel
        title="Release"
        sub={`Launch: ${launch.toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST · decided on the server, never by a student's clock`}
        tip="Students get the live PYQ Lens only when BOTH are true: the launch time has passed and you've released it. Releasing early does nothing until the launch time. Switching it off later sends students back to “launching shortly”."
      >
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.06] bg-ink-900 p-3">
          <span className="text-xs text-zinc-500">Students see now</span>
          <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-white/10 px-3 py-1 text-sm font-semibold text-white">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: look.color }} aria-hidden="true" />
            {look.label}
          </span>
          <p className="w-full text-xs text-zinc-400">{look.note}</p>
        </div>

        <ul className="mt-4 divide-y divide-white/[0.06]">
          <li className="flex items-start gap-3 py-3">
            <Rocket size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white">Released to students</div>
              <p className="text-xs text-zinc-400">
                {c.released
                  ? beforeLaunch
                    ? "Released. Students will get it automatically at the launch time."
                    : `Live since ${dateTime(c.releasedAt || launch)} IST.`
                  : beforeLaunch
                  ? "Off. At the launch time students will see “launching shortly” until you release it."
                  : "Off. Students see “launching shortly”."}
              </p>
              {confirmRelease && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-accent/30 bg-accent/[0.06] p-2.5 text-xs text-zinc-200">
                  {c.released ? "Switch PYQ Lens off for every student?" : "Release PYQ Lens to every student (from the launch time)?"}
                  <button disabled={saving} onClick={() => save({ released: !c.released }, c.released ? "PYQ Lens switched off" : "PYQ Lens released")} className="btn-primary !min-h-[30px] !px-3 !py-1 text-xs">
                    <Check size={13} /> {c.released ? "Switch off" : "Release"}
                  </button>
                  <button onClick={() => setConfirmRelease(false)} className="btn-ghost !min-h-[30px] !px-3 !py-1 text-xs">
                    Cancel
                  </button>
                </div>
              )}
            </div>
            <Toggle on={c.released} label="Released to students" disabled={saving} onChange={() => setConfirmRelease(true)} />
          </li>
          <li className="flex items-start gap-3 py-3">
            <Sparkles size={17} className={`mt-0.5 shrink-0 ${c.teaserRevealed ? "text-accent" : "text-zinc-500"}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white">Reveal the full teaser</div>
              <p className="text-xs text-zinc-400">
                {c.teaserRevealed
                  ? "On: students see the full teaser (countdown, what to expect, Contribute PYQs) instead of the small hint."
                  : "Off: students only see the small “teaser reveal coming soon” hint at the top of their dashboard."}
              </p>
            </div>
            <Toggle on={c.teaserRevealed} label="Reveal the full teaser" disabled={saving} onChange={(v) => save({ teaserRevealed: v }, v ? "Full teaser revealed" : "Back to the small hint")} />
          </li>
          <li className="flex items-start gap-3 py-3">
            {c.teaserVisible ? <Eye size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" /> : <EyeOff size={17} className="mt-0.5 shrink-0 text-zinc-500" aria-hidden="true" />}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white">Show PYQ Lens on student dashboards before launch</div>
              <p className="text-xs text-zinc-400">Turn off to hide the hint and the teaser. It doesn't affect the release.</p>
            </div>
            <Toggle on={c.teaserVisible} label="Show the teaser" disabled={saving} onChange={(v) => save({ teaserVisible: v }, v ? "Teaser shown" : "Teaser hidden")} />
          </li>
        </ul>

        {d.history.length > 0 && (
          <details className="mt-2 text-xs text-zinc-400">
            <summary className="cursor-pointer text-zinc-500 hover:text-white">Change history</summary>
            <ul className="mt-2 space-y-1">
              {d.history.map((h, i) => (
                <li key={i}>
                  {dateTime(h.at)} · {h.by}:{" "}
                  {Object.entries(h.changes)
                    .map(([key, [from, to]]) => `${key} ${JSON.stringify(from)} → ${JSON.stringify(to)}`)
                    .join(", ")}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Panel>

      <Panel title="Demo video" sub="Not shown to students before launch (kept back on purpose). Saved here for later; streams only on play" tip="Leave a field empty to use the default: the PYQ Lens demo video (1080p, 1:52, about 20 MB) from the PYQ Lens repository, and a PYQ Lens screenshot as the poster. Use an https:// address or a path on PrepTrack (e.g. /pyq-lens/demo.mp4). A smaller 720p copy will start faster on mobile data.">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Video (MP4)</span>
            <input className="input" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder={d.defaults.videoUrl} inputMode="url" spellCheck={false} />
          </label>
          <label className="block">
            <span className="label">Poster image</span>
            <input className="input" value={posterUrl} onChange={(e) => setPosterUrl(e.target.value)} placeholder={d.defaults.posterUrl} inputMode="url" spellCheck={false} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button disabled={!videoDirty || saving} onClick={() => save({ videoUrl, posterUrl }, "Video settings saved")} className="btn-primary !min-h-[36px] !px-3 !py-1.5 text-xs">
            <Save size={14} /> Save
          </button>
          {(c.videoUrl || c.posterUrl) && (
            <button disabled={saving} onClick={() => save({ videoUrl: "", posterUrl: "" }, "Back to the default video")} className="btn-ghost !min-h-[36px] !px-3 !py-1.5 text-xs">
              <RotateCcw size={14} /> Use defaults
            </button>
          )}
          <label className="ml-auto flex items-center gap-2 text-xs text-zinc-300">
            <Film size={14} className="text-zinc-500" aria-hidden="true" />
            Show “coming soon” instead of a video
            <Toggle on={c.videoDisabled} label="Show a placeholder instead of the video" disabled={saving} onChange={(v) => save({ videoDisabled: v }, v ? "Video replaced by a placeholder" : "Video shown")} />
          </label>
        </div>
      </Panel>

      <Panel title="Teaser analytics" sub="Genuine interactions only · CRs included, your account excluded · countdown ticks and refreshes are never counted" tip="Each student adds at most a few of each event per day (e.g. the teaser counts once per app session). ‘Students’ are distinct people; ‘times’ is the total. Counting started when this feature was deployed; nothing before that is estimated.">
        {a.reachedStudents === 0 && k.allTime === 0 ? (
          <EmptyNote>No teaser interactions yet. Numbers appear as students open their dashboards.</EmptyNote>
        ) : null}
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Metric label="Students reached" value={a.reachedStudents} note={a.firstDay ? `since ${shortDay(a.firstDay)}` : "no interactions yet"} />
          <Metric label="Saw the hint" value={ev.hint_impression?.unique ?? 0} note={`students · ${ev.hint_impression?.total ?? 0} times`} />
          <Metric label="Saw the teaser" value={ev.teaser_impression?.unique ?? 0} note={`students · ${ev.teaser_impression?.total ?? 0} times`} />
          <Metric label="Played the video" value={ev.video_play?.unique ?? 0} note={`students · ${ev.video_play?.total ?? 0} plays`} />
          <Metric
            label="Watched to the end"
            value={ev.video_complete?.unique ?? 0}
            note={rate(ev.video_complete?.unique ?? 0, ev.video_play?.unique ?? 0) ? `${rate(ev.video_complete.unique, ev.video_play.unique)} of students who pressed play` : "students"}
          />
          <Metric label="Tapped Contribute PYQs" value={ev.contribute_click?.unique ?? 0} note={`students · ${ev.contribute_click?.total ?? 0} taps`} />
          <Metric label="Uploaded from the teaser" value={ev.contribute_upload?.total ?? 0} note={`PYQs · ${ev.contribute_upload?.unique ?? 0} students`} />
          <Metric
            label="PYQ uploads"
            value={k.sinceTeaser ?? k.allTime}
            note={k.sinceTeaser !== null ? `since the teaser · ${k.contributorsSinceTeaser} contributors · ${k.allTime} all time` : "all time (no teaser views yet)"}
            tip="Real PYQ uploads through Resources (any status except rejected), owner accounts excluded."
          />
          <Metric label="Launch card seen" value={ev.launch_view?.unique ?? 0} note={`students · ${ev.launch_view?.total ?? 0} times`} />
        </dl>
        {a.firstDay && (
          <div className="mt-4 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.trend} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                <Tooltip content={<Tip fmt={shortDay} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                <Legend formatter={legendText} iconType="square" />
                <Bar dataKey="hintViewers" name="Saw the hint" fill={ACCENT} radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="viewers" name="Saw the teaser" fill={SERIES.posts} radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="plays" name="Video plays" fill={SERIES.comments} radius={[3, 3, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <Panel title="Preview" sub="Exactly what a student's dashboard shows in each state (your views aren't counted)">
        <Segmented
          size="sm"
          value={preview}
          onChange={setPreview}
          options={[
            { value: "hint", label: "Hint" },
            { value: "teaser", label: "Full teaser" },
            { value: "launching", label: "Launching shortly" },
            { value: "live", label: "Live" },
          ]}
        />
        <div className="mt-4">
          <Suspense fallback={<Skeleton className="h-96" />}>
            <PyqLensSection key={preview} preview={preview} />
          </Suspense>
        </div>
      </Panel>
    </motion.div>
  );
}
