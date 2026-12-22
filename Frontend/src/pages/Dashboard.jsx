import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Upload, Megaphone, ArrowUpRight, BookOpen } from "lucide-react";
import API, { markOpened } from "../api";
import { useUser } from "../context/UserContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useGame } from "../context/GameContext.jsx";
import Card from "../components/ui/Card.jsx";
import Avatar from "../components/ui/Avatar.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import OwnerAnnouncementCard from "../components/OwnerAnnouncementCard.jsx";
import { PushPrompt } from "../components/PushNotifications.jsx";
import CircuitCity, { chipCode, floorsFor } from "../components/CircuitCity.jsx";
import ExamCountdown, { UpcomingExams, useCountdownChoice } from "../components/ExamCountdown.jsx";
import { currentSemester, daysLeft } from "../utils/exams.js";
import { container, item } from "../components/ui/motion.js";
import { greeting } from "../utils/gamification.js";
import { isNew, materialTypes, shortDate, timeAgo, typeOf } from "../utils/ui.js";
import { EmojiText } from "../components/PtEmoji.jsx";

// PYQ Lens × PrepTrack: a small hint at the top, and the full card further down once the owner
// reveals it. Their own chunks, fetched after the dashboard has rendered.
const PyqLensHint = lazy(() => import("../components/pyqlens/PyqLensHint.jsx"));
const PyqLensSection = lazy(() => import("../components/pyqlens/PyqLensSection.jsx"));

// One number with a label; the whole cell is a link
// `to` starting with # scrolls within the page (a plain anchor); anything else is an app route
function Glance({ to, label, value, sub, subClass = "text-zinc-500" }) {
  const Tag = to.startsWith("#") ? "a" : Link;
  return (
    <Tag {...(to.startsWith("#") ? { href: to } : { to })} className="group min-w-0 flex-1 p-4 transition hover:bg-white/[0.03] sm:p-5">
      <div className="flex items-center gap-1 text-sm text-zinc-400">
        {label}
      </div>
      <div className="mt-1 truncate font-display text-4xl font-black text-white sm:text-5xl">{value}</div>
      <div className={`truncate text-xs ${subClass}`}>{sub}</div>
    </Tag>
  );
}

function SectionHead({ title, to, linkLabel = "View all" }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="font-display text-2xl font-extrabold text-white">{title}</h2>
      {to && (
        <Link to={to} className="flex items-center text-sm font-semibold text-zinc-400 hover:text-white">
          {linkLabel} <ChevronRight size={16} />
        </Link>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useUser();
  const { user: authUser } = useAuth();
  const game = useGame();
  const navigate = useNavigate();

  const [materials, setMaterials] = useState([]);
  const [allMaterials, setAllMaterials] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      API.get("/upload"),
      API.get("/notification"),
      API.get("/exams").catch(() => ({ data: [] })),
      API.get("/subjects").catch(() => ({ data: [] })),
    ])
      .then(([m, n, ex, subs]) => {
        setExams(ex.data);
        setMaterials(m.data.slice(0, 3));
        setAllMaterials(m.data);
        setSubjects(subs.data || []);
        setAnnouncements(n.data);
      })
      .catch((err) => console.error("Dashboard Fetch Error:", err))
      .finally(() => setLoading(false));
  }, []);

  const name = user?.name || authUser?.name || "Student";
  const firstName = name.split(" ")[0];
  // countdown: the exam the student picked, or the next one
  const { current, choose, live } = useCountdownChoice(exams);
  const thisWeek = live.filter((e) => daysLeft(e.date) <= 7).length;
  // the owner's announcements are pinned on top until the student taps "Got it"
  const pinned = announcements.filter((a) => a.fromOwner && !a.dismissed);
  const classNews = announcements.filter((a) => !a.fromOwner);
  const urgent = classNews.find((a) => a.priority && !a.read);
  const otherNews = classNews.filter((a) => a !== urgent).slice(0, 2);
  const dismiss = (note) => {
    setAnnouncements((list) => list.map((a) => (a.id === note.id ? { ...a, dismissed: true, read: true } : a)));
    API.post(`/notification/${note.id}/dismiss`).catch(() => {});
  };

  // this semester's subjects with the fewest live uploads, so students know where an upload helps most
  const sem = currentSemester(user?.batch || authUser?.batch);
  const liveIn = (id) => allMaterials.filter((m) => String(m.subjectId) === String(id) && m.status === "approved").length;
  const needNotes = subjects
    .filter((s) => s.semester === sem)
    .map((s) => ({
      ...s,
      live: liveIn(s._id),
      waiting: allMaterials.filter((m) => String(m.subjectId) === String(s._id) && m.status === "pending").length,
    }))
    .filter((s) => s.live < 3)
    .sort((a, b) => a.live - b.live || a.name.localeCompare(b.name))
    .slice(0, 4);

  // the 3D board: this semester's subjects; the ones short of notes glow warmer
  const towers = useMemo(() => {
    const live = allMaterials.filter((m) => m.status === "approved");
    const size = (n) => ({ sub: n ? `${n} upload${n === 1 ? "" : "s"}` : "Needs notes", floors: floorsFor(n), hot: !n });
    const mine = subjects.filter((s) => s.semester === sem).slice(0, 10);
    if (mine.length) return mine.map((s) => ({ id: String(s._id), code: chipCode(s.name), label: s.name, ...size(live.filter((m) => String(m.subjectId) === String(s._id)).length) }));
    // the CR hasn't added this semester's subjects yet: one tower per kind of material
    return Object.entries(materialTypes).map(([type, t]) => ({ id: `type:${type}`, code: chipCode(t.label), label: t.label, ...size(live.filter((m) => m.type === type).length) }));
  }, [subjects, allMaterials, sem]);
  const bySubject = !!towers.length && !towers[0].id.startsWith("type:");
  const [noBoard, setNoBoard] = useState(false); // this device can't draw 3D
  const cityView = useMemo(() => (window.innerWidth >= 1024 ? { radius: 12, shift: [-0.09, 0.12] } : { radius: 9.2, shift: [0, 0.05] }), []);

  // the student plus the people right around them on the leaderboard
  const myIndex = game.rank ? game.rank - 1 : -1;
  const nearby = game.leaders.slice(Math.max(0, myIndex - 1), Math.max(0, myIndex - 1) + 3);

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      {/* ===== The class as a live circuit board: one tower per subject this semester, taller with every upload ===== */}
      <section className={`relative -mx-4 -mt-5 md:-mx-8 md:-mt-8 ${noBoard ? "lg:min-h-[340px]" : "lg:h-[min(720px,calc(100vh-110px))] lg:min-h-[600px]"}`} aria-label="Your class today">
        <div className="relative z-10 px-4 pt-6 md:px-8 lg:pointer-events-none lg:absolute lg:left-0 lg:top-0 lg:pt-8">
          <div className="text-sm text-zinc-400">{greeting()}</div>
          <h1 className="mt-1 max-w-[9ch] break-words text-6xl text-white sm:text-7xl">Hi, {firstName}</h1>
          <p className="mt-3 max-w-[15rem] text-sm leading-relaxed text-zinc-300">
            {game.ahead ? (
              <>
                <span className="font-semibold text-accent">{game.ahead.score - game.xp + 1} XP</span> to pass {game.ahead.name.split(" ")[0]}
              </>
            ) : game.rank === 1 ? (
              <>You're <span className="font-semibold text-accent">#1</span> in your class</>
            ) : (
              <>Upload your first material to start earning XP</>
            )}
          </p>
        </div>

        <div className={`${noBoard ? "hidden" : ""} -mt-10 h-[400px] sm:h-[480px] lg:absolute lg:inset-0 lg:mt-0 lg:h-auto`}>
          {!loading && (
            <CircuitCity
              nodes={towers}
              view={cityView}
              onSelect={(id) => navigate(bySubject ? `/resources?sem=${sem}&subject=${id}` : "/resources")}
              onUnavailable={() => setNoBoard(true)}
              className="h-full"
            />
          )}
        </div>

        <div className={`relative z-10 px-4 md:px-8 lg:absolute lg:right-0 lg:top-8 lg:w-[372px] ${noBoard ? "mt-6 lg:mt-0" : ""}`}>
          {loading ? <Skeleton className="h-56" /> : <ExamCountdown exams={exams} current={current} choose={choose} />}
        </div>
        {bySubject && !noBoard && (
          <p className="pointer-events-none absolute bottom-3 left-8 z-10 hidden max-w-[17rem] text-sm leading-relaxed text-zinc-400 lg:block">
            Each tower is an S{sem} subject. Every upload builds it higher. Pick one to open it.
          </p>
        )}
      </section>

      {/* ===== PYQ Lens × PrepTrack hint ("teaser reveal coming soon"; shown only while the server says so) ===== */}
      <Suspense fallback={null}>
        <PyqLensHint />
      </Suspense>

      {/* ===== Announcements from the site owner (pinned until "Got it") ===== */}
      {pinned.length > 0 && (
        <motion.div variants={item} initial="hidden" animate="show" className="space-y-2">
          <AnimatePresence initial={false}>
            {pinned.map((n) => (
              <OwnerAnnouncementCard key={n.id} note={n} onDismiss={dismiss} />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* ===== Urgent announcement (only when there is one) ===== */}
      {urgent && (
        <motion.div variants={item} initial="hidden" animate="show" className="flex gap-3 rounded-2xl border border-accent/40 bg-accent/[0.07] p-4">
          <Megaphone size={18} className="mt-0.5 shrink-0 text-accent" />
          <div className="min-w-0 text-sm">
            <div className="text-white"><EmojiText text={urgent.message} size={18} big={false} /></div>
            <div className="mt-1 text-xs text-zinc-500">
              {urgent.createdBy} · {timeAgo(urgent.createdAt)}
              {urgent.editedAt && " · edited"}
            </div>
          </div>
        </motion.div>
      )}

      {/* ===== Ask once to turn on notifications on this device ===== */}
      <PushPrompt />

      {/* ===== At a glance ===== */}
      <Card variants={item} className="flex divide-x divide-white/[0.06] p-0">
        {loading ? (
          <div className="flex-1 p-5">
            <Skeleton className="h-16" />
          </div>
        ) : (
          <>
            <Glance to="#exams" label="Upcoming" value={String(live.length)} sub={live.length === 1 ? "exam" : "exams"} />
            <Glance
              to="#exams"
              label="This week"
              value={live.length ? String(thisWeek) : "—"}
              sub={thisWeek === 1 ? "exam" : "exams"}
              subClass={thisWeek ? "text-rose-400" : "text-zinc-500"}
            />
            <Glance to="/leaderboard" label="Rank" value={game.rank ? `#${game.rank}` : "—"} sub={`${game.xp} XP`} />
          </>
        )}
      </Card>

      {/* ===== PYQ Lens × PrepTrack (state decided by the server) ===== */}
      <Suspense fallback={null}>
        <PyqLensSection semester={sem} />
      </Suspense>

      <div className="grid gap-6 lg:grid-cols-[1fr,320px]">
        <div className="min-w-0 space-y-6">
          {/* ===== Upcoming exams ===== */}
          {live.length > 0 && (
            <motion.section id="exams" variants={item} initial="hidden" animate="show" className="scroll-mt-20">
              <SectionHead title={`Upcoming exams · ${live.length}`} />
              <Card variants={null} className="p-0">
                <UpcomingExams exams={live} current={current} choose={choose} />
              </Card>
            </motion.section>
          )}

          {/* ===== New materials ===== */}
          <motion.section variants={item}>
            <SectionHead title="New materials" to="/resources" />
            <Card variants={null} className="divide-y divide-white/[0.06] p-0">
              {loading ? (
                <div className="p-4">
                  <Skeleton className="h-14" />
                </div>
              ) : materials.length === 0 ? (
                <button onClick={() => navigate("/resources?upload=1")} className="flex w-full items-center gap-3 p-4 text-left text-sm text-zinc-400 hover:text-white">
                  <Upload size={16} /> Nothing yet — be the first to upload
                </button>
              ) : (
                materials.map((m) => {
                  const t = typeOf(m.type);
                  return (
                    <a
                      key={m._id}
                      href={m.fileUrl}
                      onClick={() => markOpened(m._id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 p-4 transition hover:bg-white/[0.03]"
                    >
                      <t.icon size={18} className="shrink-0 text-zinc-500" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{m.title}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                          {t.label} · {shortDate(m.releaseDate)}
                          {isNew(m.releaseDate) && <span className="font-bold text-accent">NEW</span>}
                        </div>
                      </div>
                      <ArrowUpRight size={16} className="shrink-0 text-zinc-600 group-hover:text-white" />
                    </a>
                  );
                })
              )}
            </Card>
          </motion.section>

          {/* ===== This semester's subjects that need uploads ===== */}
          {!loading && needNotes.length > 0 && (
            <motion.section variants={item} initial="hidden" animate="show">
              <SectionHead title={`S${sem} subjects that need notes`} to={`/resources`} linkLabel="All subjects" />
              <Card variants={null} className="p-0">
                <ul className="divide-y divide-white/[0.06]">
                  {needNotes.map((s) => (
                    <li key={s._id} className="flex items-center gap-3 p-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                        <BookOpen size={17} aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{s.name}</div>
                        <div className={`text-xs ${s.live ? "text-zinc-500" : "text-rose-300"}`}>
                          {s.live
                            ? `Only ${s.live} upload${s.live === 1 ? "" : "s"} so far`
                            : s.waiting
                            ? `${s.waiting} waiting for review, nothing live yet`
                            : "Nothing yet. Be the first!"}
                        </div>
                      </div>
                      <button
                        onClick={() => navigate(`/resources?upload=1&sem=${sem}&subject=${s._id}`)}
                        className="btn-ghost !min-h-[34px] shrink-0 !px-3 !py-1.5 text-xs"
                      >
                        <Upload size={14} /> Upload
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="border-t border-white/[0.06] px-4 py-2.5 text-xs text-zinc-500">
                  Earn <span className="font-semibold text-accent">+15 XP</span> for a PYQ, +10 for notes, +8 for slides once it goes live.
                </p>
              </Card>
            </motion.section>
          )}

          {/* ===== Announcements ===== */}
          {otherNews.length > 0 && (
            <motion.section variants={item} initial="hidden" animate="show">
              <SectionHead title="Announcements" />
              <Card variants={null} className="divide-y divide-white/[0.06] p-0">
                {otherNews.map((n) => (
                  <div key={n.id} className="p-4">
                    <div className="text-sm text-zinc-200"><EmojiText text={n.message} size={18} big={false} /></div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {n.createdBy} · {timeAgo(n.createdAt)}
                      {n.editedAt && " · edited"}
                    </div>
                  </div>
                ))}
              </Card>
            </motion.section>
          )}

        </div>

        {/* ===== Side column (desktop) ===== */}
        <div className="hidden space-y-6 lg:block">
          {nearby.length > 0 && (
            <section>
              <SectionHead title="Around you" to="/leaderboard" linkLabel="Ranks" />
              <Card variants={null} className="divide-y divide-white/[0.06] p-0">
                {nearby.map((p) => {
                  const r = game.leaders.indexOf(p) + 1;
                  const me = !!p.isMe;
                  return (
                    <div key={p.name} className={`flex items-center gap-3 px-4 py-3 ${me ? "bg-accent/[0.06]" : ""}`}>
                      <span className="w-6 font-display text-sm font-bold text-zinc-500">#{r}</span>
                      <Avatar name={p.name} size={28} />
                      <span className={`flex-1 truncate text-sm ${me ? "font-semibold text-accent" : "text-white"}`}>
                        {me ? "You" : p.name}
                      </span>
                      <span className="text-sm font-bold text-zinc-300">{p.score}</span>
                    </div>
                  );
                })}
              </Card>
            </section>
          )}
        </div>
      </div>
    </motion.div>
  );
}
