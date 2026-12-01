import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MotionConfig, animate, motion, useInView } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Download,
  Flag,
  MessagesSquare,
  PlayCircle,
  ThumbsUp,
  Trophy,
  Upload,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useRules } from "../utils/rules.js";

// The About page looks like a study notebook on a dark desk: faint ruled lines, a margin line,
// a serif headline, yellow highlighter, handwritten chalk notes, taped index cards and a rubber stamp.
// The fonts are only loaded when this page opens, so the rest of the app stays as fast as before.

const REPO = "https://github.com/ManishAdithya/PrepTrack";
const FONTS = "https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=Fraunces:opsz,wght@9..144,500;9..144,700;9..144,800&display=swap";

const C = {
  paper: "#0E0F12", // the page: a dark desk
  card: "#17181D",
  ink: "#F2EFE6", // chalk white
  soft: "#A9A497",
  red: "#FF6F61", // coral chalk
  blue: "rgba(255,255,255,0.045)", // faint ruled lines
  line: "rgba(255,255,255,0.12)",
  hi: "#FFD60A",
  noteInk: "#1D1B17", // text on the paper sticky notes
  noteSoft: "#5B554A",
};
const serif = { fontFamily: "'Fraunces', Georgia, serif" };
const hand = { fontFamily: "'Caveat', 'Comic Sans MS', cursive" };
const spring = { type: "spring", stiffness: 220, damping: 22 };

const FEATURES = [
  { icon: BookOpen, title: "Study materials", text: "Notes, slides and previous year papers, sorted S1 to S6 and then by subject, with search across every semester." },
  { icon: Upload, title: "Share what you have", text: "Pick the semester and subject, add a Drive or OneDrive link. One place instead of ten WhatsApp groups." },
  { icon: CalendarClock, title: "Exam countdown", text: "Your CRs post the exam schedule, and your dashboard counts down to the next exam." },
  { icon: MessagesSquare, title: "Class forum", text: "Ask doubts, answer them, find study partners. Only your class can see it." },
  { icon: Trophy, title: "XP and leaderboard", text: "Earn XP when your uploads go live and climb the class leaderboard. You can hide your name any time." },
  { icon: Download, title: "Install it like an app", text: "Add PrepTrack to your phone's home screen or your laptop. It always opens the latest version." },
];
const TILTS = [-2, 1.5, -1, 2, -1.5, 1];
const TAPES = ["rgba(255,214,10,0.55)", "rgba(120,190,255,0.5)", "rgba(255,150,170,0.5)"];

const XP = [
  { label: "Previous year paper", xp: 15 },
  { label: "Notes", xp: 10 },
  { label: "Slides", xp: 8 },
  { label: "Anything else", xp: 5 },
];

// Yellow highlighter that swipes across the words when they come into view
function Highlight({ children, delay = 0.2 }) {
  return (
    <span className="relative inline-block whitespace-nowrap">
      <motion.span
        aria-hidden
        className="absolute -inset-x-1.5 bottom-[0.02em] top-[0.14em] -z-10 origin-left -rotate-1 rounded-sm"
        style={{ background: C.hi, opacity: 0.85 }}
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1], delay }}
      />
      <span className="relative" style={{ color: C.noteInk }}>
        {children}
      </span>
    </span>
  );
}

// A red pen circle drawn around its content
function PenCircle({ children, delay = 0 }) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center self-start">
      <svg aria-hidden className="pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        <motion.path
          d="M50 6 C 80 4, 97 24, 95 52 C 93 80, 70 96, 46 94 C 20 92, 4 74, 6 48 C 8 22, 28 8, 56 9"
          fill="none"
          stroke={C.red}
          strokeWidth="3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: "easeInOut", delay }}
        />
      </svg>
      {children}
    </span>
  );
}

function CountUp({ to }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.8 });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const c = animate(0, to, { duration: 1, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [inView, to]);
  return <span ref={ref}>{n}</span>;
}

// A heading with a handwritten aside next to it
function Heading({ children, note }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.6 }}
      transition={spring}
      className="flex flex-wrap items-end gap-x-3"
    >
      <h2 className="text-3xl font-bold tracking-tight sm:text-4xl" style={{ ...serif, color: C.ink }}>
        {children}
      </h2>
      {note && (
        <span className="-rotate-2 pb-1 text-2xl" style={{ ...hand, color: C.red }}>
          {note}
        </span>
      )}
    </motion.div>
  );
}

// The ink button with a yellow block shadow, which presses down when clicked
function InkButton({ to, children }) {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-2 rounded-lg border-2 px-5 py-3 text-sm font-bold transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#FFD60A] active:translate-x-1 active:translate-y-1 active:shadow-[0_0_0_#FFD60A]"
      style={{ background: C.ink, color: C.noteInk, borderColor: C.ink, boxShadow: "4px 4px 0 #FFD60A" }}
    >
      {children}
      <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

export default function About() {
  const { user } = useAuth();
  const rules = useRules();

  useEffect(() => {
    if (document.querySelector(`link[href="${FONTS}"]`)) return;
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = FONTS;
    document.head.appendChild(l);
  }, []);

  const STEPS = [
    { icon: Upload, title: "You upload", text: "Anyone in the class can share a link to notes, slides or PYQs." },
    {
      icon: ThumbsUp,
      title: "The class checks it",
      text: `It goes live when a CR approves it or ${rules.approveUpvotes} classmates mark it Helpful. ${rules.trustedXp}+ XP? It publishes instantly.`,
    },
    { icon: Flag, title: "Bad uploads vanish", text: `${rules.hideReports} reports hide an upload until a CR looks at it.` },
  ];

  const home = user ? "/" : "/login";

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="relative min-h-screen overflow-x-clip"
        style={{
          color: C.ink,
          backgroundColor: C.paper,
          // ruled notebook lines
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 31px, ${C.blue} 31px, ${C.blue} 32px)`,
        }}
      >
        {/* the red margin line */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-5 w-px sm:left-10" style={{ background: "rgba(255,111,97,0.3)" }} />
        {/* punched holes */}
        <div aria-hidden className="pointer-events-none absolute left-1.5 top-0 hidden h-full flex-col justify-around py-40 sm:flex">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-4 w-4 rounded-full" style={{ background: "#050506", boxShadow: "inset 1px 1px 3px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.06)" }} />
          ))}
        </div>

        <header className="relative z-20 border-b" style={{ borderColor: C.line, background: "rgba(14,15,18,0.92)" }}>
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 pl-9 pr-4 sm:pl-16 md:h-16">
            <Link to={home} className="flex items-center gap-2.5" aria-label="PrepTrack home">
              <img src="/logo.svg" alt="" width={32} height={32} className="h-8 w-8" />
              <span className="text-xl font-extrabold tracking-tight" style={serif}>
                PrepTrack
              </span>
            </Link>
            <Link to={home} className="group inline-flex items-center gap-1.5 text-sm font-semibold underline decoration-2 underline-offset-4" style={{ textDecorationColor: C.hi }}>
              <ArrowLeft size={15} className="transition-transform group-hover:-translate-x-1" />
              {user ? "Back to the app" : "Back to sign in"}
            </Link>
          </div>
        </header>

        <main className="relative mx-auto max-w-5xl space-y-16 pb-16 pl-9 pr-4 pt-8 sm:space-y-20 sm:pl-16 md:pt-14">
          {/* Hero */}
          <section className="grid items-center gap-10 lg:grid-cols-[1.25fr,1fr]">
            <div>
              <motion.div
                initial={{ opacity: 0, rotate: -8, x: -10 }}
                animate={{ opacity: 1, rotate: -3, x: 0 }}
                transition={{ ...spring, delay: 0.1 }}
                className="inline-flex items-center gap-2 text-2xl sm:text-3xl"
                style={{ ...hand, color: C.red }}
              >
                new here? read this first
                <svg width="46" height="30" viewBox="0 0 46 30" fill="none" aria-hidden className="mt-3">
                  <motion.path
                    d="M2 4 C 14 2, 30 6, 38 22 M38 22 L 30 19 M38 22 L 41 13"
                    stroke={C.red}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.7, delay: 0.5 }}
                  />
                </svg>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: 0.2 }}
                className="relative z-0 mt-3 text-[2.6rem] font-extrabold leading-[1.05] tracking-tight sm:text-6xl"
                style={serif}
              >
                Everything your class needs for exams, <Highlight delay={0.8}>in one place.</Highlight>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: 0.4 }}
                className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg"
                style={{ color: C.soft }}
              >
                PrepTrack is a study platform for one college class. Notes, slides, previous year papers and exam dates, shared by the
                students themselves and checked by the class.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: 0.55 }}
                className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4"
              >
                <InkButton to={user ? "/" : "/signup"}>{user ? "Open PrepTrack" : "Sign up free"}</InkButton>
                {!user && (
                  <Link to="/login" className="text-sm font-semibold underline decoration-2 underline-offset-4 transition hover:decoration-[3px]" style={{ textDecorationColor: C.red }}>
                    I already have an account
                  </Link>
                )}
              </motion.div>
            </div>

            {/* a little pile of what's inside */}
            <div className="relative mx-auto h-80 w-full max-w-sm" aria-hidden>
              {[
                { top: "0%", left: "2%", rot: -6, bg: "#FFF8C4", title: "PYQ · Control Systems", sub: "2023 end-sem · 12 helpful", d: 0.35 },
                { top: "35%", left: "22%", rot: 4, bg: "#FFFFFF", title: "Exam in 3 days", sub: "Power Systems · 9:30 AM", d: 0.5 },
                { top: "69%", left: "6%", rot: -3, bg: "#DDF0FF", title: "+15 XP", sub: "your PYQ just went live", d: 0.65 },
              ].map((n, i) => (
                <motion.div
                  key={n.title}
                  initial={{ opacity: 0, y: -40, rotate: n.rot * 2 }}
                  animate={{ opacity: 1, y: 0, rotate: n.rot }}
                  transition={{ type: "spring", stiffness: 160, damping: 14, delay: n.d }}
                  whileHover={{ rotate: 0, scale: 1.05, zIndex: 10 }}
                  className="absolute w-60 rounded-md px-4 py-3.5 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.8)]"
                  style={{ top: n.top, left: n.left, background: n.bg, color: C.noteInk }}
                >
                  <span className="absolute -top-2.5 left-1/2 h-5 w-14 -translate-x-1/2 rotate-2" style={{ background: TAPES[i] }} />
                  <div className="whitespace-nowrap text-base font-bold" style={serif}>
                    {n.title}
                  </div>
                  <div className="mt-0.5 text-xl leading-none" style={{ ...hand, color: C.noteSoft }}>
                    {n.sub}
                  </div>
                </motion.div>
              ))}
            </div>
          </section>

          {/* Features */}
          <section>
            <Heading note="(the good stuff)">What you get</Heading>
            <div className="mt-9 grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <motion.div
                  key={f.title}
                  initial={{ opacity: 0, y: -30, rotate: TILTS[i] * 3 }}
                  whileInView={{ opacity: 1, y: 0, rotate: TILTS[i] }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ type: "spring", stiffness: 170, damping: 15, delay: (i % 3) * 0.08 }}
                  whileHover={{ rotate: 0, y: -6, transition: { type: "spring", stiffness: 300, damping: 18 } }}
                  className="group relative rounded-md border p-5 pt-6 shadow-[0_12px_28px_-12px_rgba(0,0,0,0.8)] transition-colors hover:border-white/25"
                  style={{
                    backgroundColor: C.card,
                    borderColor: C.line,
                    backgroundImage: `linear-gradient(to bottom, transparent 44px, rgba(255,111,97,0.45) 44px, rgba(255,111,97,0.45) 45px, transparent 45px), repeating-linear-gradient(to bottom, transparent 0, transparent 23px, ${C.blue} 23px, ${C.blue} 24px)`,
                  }}
                >
                  <span className="absolute -top-3 left-6 h-6 w-16 -rotate-3" style={{ background: TAPES[i % 3] }} />
                  <div className="flex items-center gap-2.5">
                    <f.icon size={18} style={{ color: C.red }} className="transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-125" aria-hidden="true" />
                    <h3 className="text-lg font-bold" style={serif}>
                      {f.title}
                    </h3>
                  </div>
                  <p className="mt-4 text-[15px] leading-6" style={{ color: C.soft }}>
                    {f.text}
                  </p>
                </motion.div>
              ))}
            </div>
          </section>

          {/* How uploads stay useful */}
          <section>
            <Heading note="no spam, promise">How uploads stay useful</Heading>
            <ol className="mt-9 grid gap-8 md:grid-cols-3 md:gap-6">
              {STEPS.map((s, i) => (
                <motion.li
                  key={s.title}
                  initial={{ opacity: 0, x: -16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.5 }}
                  transition={{ ...spring, delay: i * 0.15 }}
                  className="relative flex gap-4"
                >
                  <PenCircle delay={0.2 + i * 0.25}>
                    <span className="flex h-12 w-12 items-center justify-center text-4xl font-bold leading-none" style={{ ...hand, color: C.red }}>
                      {i + 1}
                    </span>
                  </PenCircle>
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-2 text-lg font-bold" style={serif}>
                      {s.title} <s.icon size={16} style={{ color: C.soft }} aria-hidden="true" />
                    </h3>
                    <p className="mt-1 text-[15px] leading-6" style={{ color: C.soft }}>
                      {s.text}
                    </p>
                  </div>
                  {i < STEPS.length - 1 && (
                    <span aria-hidden className="absolute -right-5 top-3 hidden text-3xl md:block" style={{ ...hand, color: C.red }}>
                      →
                    </span>
                  )}
                </motion.li>
              ))}
            </ol>
          </section>

          {/* XP scorecard + class register */}
          <section className="grid gap-8 lg:grid-cols-2">
            <motion.div
              initial={{ opacity: 0, y: 24, rotate: -1.5 }}
              whileInView={{ opacity: 1, y: 0, rotate: -0.6 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={spring}
              className="relative rounded-md border-2 p-6"
              style={{ borderColor: "rgba(242,239,230,0.5)", background: C.card }}
            >
              <div className="flex items-baseline justify-between gap-3 border-b-2 pb-3" style={{ borderColor: "rgba(242,239,230,0.5)" }}>
                <h3 className="text-xl font-bold" style={serif}>
                  XP scorecard
                </h3>
                <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: C.soft }}>
                  per upload that goes live
                </span>
              </div>
              <table className="mt-2 w-full text-[15px]">
                <tbody>
                  {XP.map((x) => (
                    <tr key={x.label} className="border-b border-dashed last:border-0" style={{ borderColor: C.line }}>
                      <td className="py-3">{x.label}</td>
                      <td className="py-3 text-right text-3xl font-bold leading-none" style={{ ...hand, color: C.red }}>
                        +<CountUp to={x.xp} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <motion.p
                initial={{ opacity: 0, rotate: -6, scale: 0.9 }}
                whileInView={{ opacity: 1, rotate: -3, scale: 1 }}
                viewport={{ once: true }}
                transition={{ ...spring, delay: 0.6 }}
                className="mt-3 text-2xl"
                style={{ ...hand, color: C.red }}
              >
                reach {rules.trustedXp} XP → you're trusted, uploads go live instantly ✓
              </motion.p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 24, rotate: 1.5 }}
              whileInView={{ opacity: 1, y: 0, rotate: 0.5 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ ...spring, delay: 0.1 }}
              className="rounded-md border-2 p-6"
              style={{ borderColor: "rgba(242,239,230,0.5)", background: C.card }}
            >
              <div className="border-b-2 pb-3" style={{ borderColor: "rgba(242,239,230,0.5)" }}>
                <h3 className="text-xl font-bold" style={serif}>
                  Class register
                </h3>
              </div>
              <dl className="mt-2 text-[15px]">
                {[
                  { who: "Students", what: "Share material, vote on uploads, ask and answer in the forum." },
                  { who: "CRs", what: "Set the subjects, approve uploads, post exams and announcements, help with forgotten passwords." },
                  { who: "Admin", what: "Runs the site, posts important notices and reads every piece of feedback." },
                ].map((r, i) => (
                  <motion.div
                    key={r.who}
                    initial={{ opacity: 0, x: 14 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ ...spring, delay: 0.25 + i * 0.12 }}
                    className="grid grid-cols-[6.5rem,1fr] gap-3 border-b border-dashed py-3 last:border-0"
                    style={{ borderColor: C.line }}
                  >
                    <dt className="font-bold" style={serif}>
                      <Highlight delay={0.4 + i * 0.15}>{r.who}</Highlight>
                    </dt>
                    <dd style={{ color: C.soft }}>{r.what}</dd>
                  </motion.div>
                ))}
              </dl>
            </motion.div>
          </section>

          {/* Class only, with a rubber stamp */}
          <section className="relative">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={spring}
              className="relative overflow-hidden rounded-md border-2 border-dashed p-6 md:pr-64"
              style={{ borderColor: "rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.03)" }}
            >
              <h3 className="text-xl font-bold" style={serif}>
                Your class only
              </h3>
              <p className="mt-1.5 max-w-xl text-[15px] leading-6" style={{ color: C.soft }}>
                Right now PrepTrack is open to the EEE 2024 batch at Amrita. You sign in with your roll number, and each class only ever sees its
                own materials, forum and leaderboard.
              </p>
              <motion.div
                aria-hidden
                initial={{ opacity: 0, scale: 2.4, rotate: -24 }}
                whileInView={{ opacity: 0.9, scale: 1, rotate: -12 }}
                viewport={{ once: true, amount: "some" }}
                transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.35 }}
                className="mt-5 inline-block rounded-md border-4 px-4 py-1.5 text-xl font-extrabold uppercase tracking-[0.2em] md:absolute md:right-8 md:top-9 md:mt-0"
                style={{ ...serif, color: C.red, borderColor: C.red, mixBlendMode: "screen" }}
              >
                Class only
              </motion.div>
            </motion.div>
          </section>

          {/* Sign-off */}
          <section className="pt-2 text-center">
            <motion.h2
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={spring}
              className="relative z-0 text-4xl font-extrabold tracking-tight sm:text-5xl"
              style={serif}
            >
              Prepare. Share. <Highlight delay={0.5}>Score.</Highlight>
            </motion.h2>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ ...spring, delay: 0.2 }}
              className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-4"
            >
              <InkButton to={user ? "/" : "/signup"}>{user ? "Open PrepTrack" : "Create your account"}</InkButton>
              <a
                href={REPO + "#readme"}
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold underline decoration-2 underline-offset-4"
                style={{ textDecorationColor: C.red }}
              >
                <PlayCircle size={16} className="transition-transform group-hover:scale-125" /> Watch the demo
              </a>
            </motion.div>
            <p className="mt-10 -rotate-1 text-2xl" style={{ ...hand, color: C.soft }}>
              made by students, for students ✎
            </p>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}
