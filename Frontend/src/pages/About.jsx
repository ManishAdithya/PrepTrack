import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Download,
  Flag,
  Lock,
  MessagesSquare,
  PlayCircle,
  ShieldCheck,
  ThumbsUp,
  Trophy,
  Upload,
  Users,
} from "lucide-react";
import { Brand } from "../components/NavSidebar.jsx";
import AuroraBackground from "../components/AuroraBackground.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useRules } from "../utils/rules.js";
import { container, item } from "../components/ui/motion.js";

const REPO = "https://github.com/ManishAdithya/PrepTrack";

const FEATURES = [
  {
    icon: BookOpen,
    title: "Study materials",
    text: "Notes, slides and previous year papers, sorted S1 to S6 and then by subject, with search across every semester.",
  },
  {
    icon: Upload,
    title: "Share what you have",
    text: "Pick the semester and subject, then add a Google Drive or OneDrive link. Your classmates get it in one place instead of ten WhatsApp groups.",
  },
  {
    icon: CalendarClock,
    title: "Exam countdown",
    text: "Your CRs post the exam schedule, and your dashboard counts down to the next exam.",
  },
  {
    icon: MessagesSquare,
    title: "Class forum",
    text: "Ask doubts, answer them, find study partners. Only your class can see it.",
  },
  {
    icon: Trophy,
    title: "XP and leaderboard",
    text: "Earn XP when your uploads go live and climb the class leaderboard. You can hide your name from it any time.",
  },
  {
    icon: Download,
    title: "Install it like an app",
    text: "Add PrepTrack to your phone's home screen or your laptop. It always opens the latest version.",
  },
];

const XP = [
  { label: "PYQ", xp: 15 },
  { label: "Notes", xp: 10 },
  { label: "Slides", xp: 8 },
  { label: "Other", xp: 5 },
];

export default function About() {
  const { user } = useAuth();
  const rules = useRules();

  const STEPS = [
    { icon: Upload, title: "You upload", text: "Anyone in the class can share a link to notes, slides or PYQs." },
    {
      icon: ThumbsUp,
      title: "The class checks it",
      text: `It goes live when a CR approves it or ${rules.approveUpvotes} classmates mark it Helpful. Students with ${rules.trustedXp}+ XP publish instantly.`,
    },
    {
      icon: Flag,
      title: "Bad uploads disappear",
      text: `${rules.hideReports} reports hide an upload until a CR looks at it.`,
    },
  ];

  return (
    <div className="relative min-h-screen text-zinc-100">
      <AuroraBackground />

      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 md:h-16 md:px-8">
          <Link to={user ? "/" : "/login"} aria-label="PrepTrack home">
            <Brand subtitle="EEE · Amrita" />
          </Link>
          <Link to={user ? "/" : "/login"} className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-400 transition hover:text-white">
            <ArrowLeft size={16} /> {user ? "Back to the app" : "Back to sign in"}
          </Link>
        </div>
      </header>

      <motion.main variants={container} initial="hidden" animate="show" className="mx-auto max-w-5xl space-y-16 px-4 pb-20 pt-10 md:px-8 md:pt-16">
        {/* Hero */}
        <motion.section variants={item} className="text-center">
          <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
            By students, for students
          </div>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold uppercase leading-[1.02] tracking-tight text-white sm:text-6xl">
            Everything your class needs for exams, <span className="text-accent">in one place.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-zinc-400 sm:text-lg">
            PrepTrack is a study platform for one college class. Notes, slides, previous year papers and exam dates, shared by the
            students themselves and checked by the class.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {user ? (
              <Link to="/" className="btn-primary">
                Open PrepTrack <ArrowRight size={16} />
              </Link>
            ) : (
              <>
                <Link to="/signup" className="btn-primary">
                  Sign up free <ArrowRight size={16} />
                </Link>
                <Link to="/login" className="btn-ghost">
                  I already have an account
                </Link>
              </>
            )}
          </div>
        </motion.section>

        {/* Features */}
        <motion.section variants={item}>
          <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">What you get</h2>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl border border-white/[0.08] bg-ink-800/80 p-5 transition hover:border-accent/30">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <f.icon size={20} aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-semibold text-white">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{f.text}</p>
              </div>
            ))}
          </div>
        </motion.section>

        {/* How uploads go live */}
        <motion.section variants={item}>
          <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">How uploads stay useful</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm text-zinc-400">The class keeps the library clean, not one person.</p>
          <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl border border-white/[0.08] bg-ink-800/80 p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent font-display text-sm font-bold text-black">{i + 1}</span>
                  <s.icon size={18} className="text-accent" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-semibold text-white">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{s.text}</p>
              </li>
            ))}
          </ol>
        </motion.section>

        {/* XP + roles */}
        <motion.section variants={item} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.08] bg-ink-800/80 p-6">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Trophy size={18} className="text-accent" /> XP for every upload that goes live
            </div>
            <div className="mt-5 grid grid-cols-4 gap-2">
              {XP.map((x) => (
                <div key={x.label} className="rounded-xl bg-white/[0.04] px-2 py-3 text-center">
                  <div className="font-display text-2xl font-bold text-accent">+{x.xp}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">{x.label}</div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm text-zinc-400">Reach {rules.trustedXp} XP and you become trusted: your uploads publish straight away.</p>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-ink-800/80 p-6">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Users size={18} className="text-accent" /> Who does what
            </div>
            <ul className="mt-5 space-y-3 text-sm">
              <li className="flex gap-3">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-accent" />
                <span className="text-zinc-300">
                  <b className="text-white">Students</b> share material, vote on uploads, ask and answer in the forum.
                </span>
              </li>
              <li className="flex gap-3">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-accent" />
                <span className="text-zinc-300">
                  <b className="text-white">CRs</b> set the subjects, approve uploads, post exams and announcements, and help with forgotten
                  passwords.
                </span>
              </li>
              <li className="flex gap-3">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-accent" />
                <span className="text-zinc-300">
                  <b className="text-white">Admin</b> runs the site, posts important notices and reads every piece of feedback.
                </span>
              </li>
            </ul>
          </div>
        </motion.section>

        {/* Privacy */}
        <motion.section variants={item} className="flex flex-col items-start gap-4 rounded-2xl border border-accent/25 bg-accent/[0.06] p-6 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-black">
            <Lock size={20} aria-hidden="true" />
          </div>
          <div>
            <div className="font-semibold text-white">Your class only</div>
            <p className="mt-1 text-sm text-zinc-300">
              Right now PrepTrack is open to the EEE 2024 batch at Amrita. You sign in with your roll number, and each class only ever sees
              its own materials, forum and leaderboard.
            </p>
          </div>
        </motion.section>

        {/* Final CTA */}
        <motion.section variants={item} className="text-center">
          <h2 className="text-3xl font-bold uppercase tracking-tight text-white sm:text-4xl">
            Prepare. Share. <span className="text-accent">Score.</span>
          </h2>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {user ? (
              <Link to="/" className="btn-primary">
                Open PrepTrack <ArrowRight size={16} />
              </Link>
            ) : (
              <Link to="/signup" className="btn-primary">
                Create your account <ArrowRight size={16} />
              </Link>
            )}
            <a href={REPO + "#readme"} target="_blank" rel="noreferrer" className="btn-ghost">
              <PlayCircle size={16} /> Watch the demo
            </a>
          </div>
          <p className="mt-10 text-xs text-zinc-600">PrepTrack · by students, for students</p>
        </motion.section>
      </motion.main>
    </div>
  );
}
