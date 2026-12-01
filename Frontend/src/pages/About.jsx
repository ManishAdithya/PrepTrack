import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MotionConfig, animate, motion, useInView, useScroll, useSpring, useTransform } from "framer-motion";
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

const REPO = "https://github.com/ManishAdithya/PrepTrack";
const spring = { type: "spring", stiffness: 240, damping: 24 };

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

// Fades and rises into view the first time it scrolls on screen
const reveal = {
  hidden: { opacity: 0, y: 32 },
  show: { opacity: 1, y: 0, transition: { ...spring, staggerChildren: 0.08, delayChildren: 0.05 } },
};
const child = {
  hidden: { opacity: 0, y: 22, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: spring },
};

function Section({ className = "", children }) {
  return (
    <motion.section variants={reveal} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} className={className}>
      {children}
    </motion.section>
  );
}

// A card that lifts and lights up its border on hover
function HoverCard({ className = "", children, as = "div" }) {
  const Tag = as === "li" ? motion.li : motion.div;
  return (
    <Tag
      variants={child}
      whileHover={{ y: -6, transition: { type: "spring", stiffness: 400, damping: 22 } }}
      className={`group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-800/80 p-5 transition-[border-color,box-shadow] duration-300 hover:border-accent/40 hover:shadow-[0_12px_40px_-12px_rgba(255,214,10,0.35)] ${className}`}
    >
      {/* a light sweep across the card on hover */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent opacity-0 transition-all duration-700 group-hover:left-[120%] group-hover:opacity-100"
      />
      {children}
    </Tag>
  );
}

function IconTile({ icon: Icon, className = "" }) {
  return (
    <div
      className={`flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 group-hover:bg-accent group-hover:text-black ${className}`}
    >
      <Icon size={20} aria-hidden="true" />
    </div>
  );
}

// Counts up from 0 when it scrolls into view
function CountUp({ to, prefix = "" }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const c = animate(0, to, { duration: 1.1, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [inView, to]);
  return (
    <span ref={ref}>
      {prefix}
      {n}
    </span>
  );
}

// The headline rises in word by word
function Headline({ words, accent }) {
  const all = [...words.map((w) => ({ w })), ...accent.map((w) => ({ w, hi: true }))];
  return (
    <motion.h1
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.15 } } }}
      className="mx-auto mt-5 max-w-3xl text-4xl font-bold uppercase leading-[1.02] tracking-tight text-white sm:text-6xl"
    >
      {all.map(({ w, hi }, i) => (
        <span key={i} className="inline-block overflow-hidden pb-1 align-bottom">
          <motion.span
            className={`inline-block ${hi ? "text-accent" : ""}`}
            variants={{
              hidden: { y: "110%", rotate: 4, opacity: 0 },
              show: { y: 0, rotate: 0, opacity: 1, transition: { type: "spring", stiffness: 200, damping: 20 } },
            }}
          >
            {w}
          </motion.span>
          {i < all.length - 1 && " "}
        </span>
      ))}
    </motion.h1>
  );
}

export default function About() {
  const { user } = useAuth();
  const rules = useRules();

  // thin progress bar under the header while reading
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 30 });
  // the hero glow drifts and fades as you scroll away
  const glowY = useTransform(scrollYProgress, [0, 0.4], [0, 120]);
  const glowOpacity = useTransform(scrollYProgress, [0, 0.3], [1, 0]);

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

  const ctaArrow = (
    <motion.span className="inline-flex" animate={{ x: [0, 4, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}>
      <ArrowRight size={16} />
    </motion.span>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-clip text-zinc-100">
        <AuroraBackground />

        <motion.header
          initial={{ y: -64, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={spring}
          className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-950/90 backdrop-blur"
        >
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 md:h-16 md:px-8">
            <Link to={user ? "/" : "/login"} aria-label="PrepTrack home">
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                <Brand subtitle="EEE · Amrita" />
              </motion.div>
            </Link>
            <Link
              to={user ? "/" : "/login"}
              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-400 transition hover:text-white"
            >
              <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
              {user ? "Back to the app" : "Back to sign in"}
            </Link>
          </div>
          <motion.div style={{ scaleX: progress }} className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent" />
        </motion.header>

        <main className="mx-auto max-w-5xl space-y-20 px-4 pb-20 pt-10 md:px-8 md:pt-16">
          {/* Hero */}
          <section className="relative text-center">
            <motion.div
              aria-hidden
              style={{ y: glowY, opacity: glowOpacity }}
              className="pointer-events-none absolute inset-x-0 top-10 -z-10 mx-auto h-72 w-72 sm:h-96 sm:w-[36rem]"
            >
              <motion.div
                className="h-full w-full rounded-full bg-accent/20 blur-3xl"
                animate={{ scale: [1, 1.15, 1], opacity: [0.55, 0.85, 0.55] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.8, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ ...spring, delay: 0.05 }}
              className="relative mx-auto inline-flex items-center gap-1.5 overflow-hidden rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
              </span>
              By students, for students
            </motion.div>

            <Headline words={["Everything", "your", "class", "needs", "for", "exams,"]} accent={["in", "one", "place."]} />

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 0.85 }}
              className="mx-auto mt-5 max-w-2xl text-base text-zinc-400 sm:text-lg"
            >
              PrepTrack is a study platform for one college class. Notes, slides, previous year papers and exam dates, shared by the
              students themselves and checked by the class.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 1 }}
              className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
            >
              {user ? (
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.96 }}>
                  <Link to="/" className="btn-primary shadow-[0_8px_30px_-8px_rgba(255,214,10,0.6)]">
                    Open PrepTrack {ctaArrow}
                  </Link>
                </motion.div>
              ) : (
                <>
                  <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.96 }}>
                    <Link to="/signup" className="btn-primary shadow-[0_8px_30px_-8px_rgba(255,214,10,0.6)]">
                      Sign up free {ctaArrow}
                    </Link>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
                    <Link to="/login" className="btn-ghost">
                      I already have an account
                    </Link>
                  </motion.div>
                </>
              )}
            </motion.div>

            {/* scroll hint */}
            <motion.div
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.6 }}
              className="mx-auto mt-12 hidden h-9 w-6 justify-center rounded-full border border-white/15 pt-1.5 sm:flex"
            >
              <motion.span
                className="h-2 w-1 rounded-full bg-accent"
                animate={{ y: [0, 12, 0], opacity: [1, 0.2, 1] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              />
            </motion.div>
          </section>

          {/* Features */}
          <Section>
            <motion.h2 variants={child} className="text-center text-2xl font-bold text-white sm:text-3xl">
              What you get
            </motion.h2>
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <HoverCard key={f.title}>
                  <IconTile icon={f.icon} />
                  <h3 className="mt-4 font-semibold text-white">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{f.text}</p>
                </HoverCard>
              ))}
            </div>
          </Section>

          {/* How uploads go live */}
          <Section>
            <motion.h2 variants={child} className="text-center text-2xl font-bold text-white sm:text-3xl">
              How uploads stay useful
            </motion.h2>
            <motion.p variants={child} className="mx-auto mt-2 max-w-xl text-center text-sm text-zinc-400">
              The class keeps the library clean, not one person.
            </motion.p>
            <div className="relative mt-8">
              {/* a line that draws itself across the three steps */}
              <motion.div
                aria-hidden
                variants={{ hidden: { scaleX: 0 }, show: { scaleX: 1, transition: { duration: 1.2, ease: "easeInOut", delay: 0.3 } } }}
                className="absolute left-[16%] right-[16%] top-9 hidden h-px origin-left bg-gradient-to-r from-accent/0 via-accent/60 to-accent/0 md:block"
              />
              <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {STEPS.map((s, i) => (
                  <HoverCard key={s.title} as="li">
                    <div className="flex items-center gap-3">
                      <motion.span
                        variants={{
                          hidden: { scale: 0, rotate: -90 },
                          show: { scale: 1, rotate: 0, transition: { type: "spring", stiffness: 300, damping: 15, delay: 0.25 + i * 0.25 } },
                        }}
                        className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-accent font-display text-sm font-bold text-black shadow-[0_0_20px_rgba(255,214,10,0.45)]"
                      >
                        {i + 1}
                      </motion.span>
                      <s.icon size={18} className="text-accent transition-transform duration-300 group-hover:scale-125" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-semibold text-white">{s.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{s.text}</p>
                  </HoverCard>
                ))}
              </ol>
            </div>
          </Section>

          {/* XP + roles */}
          <Section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <HoverCard className="!p-6">
              <div className="flex items-center gap-2 font-semibold text-white">
                <Trophy size={18} className="text-accent transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-125" /> XP for
                every upload that goes live
              </div>
              <div className="mt-5 grid grid-cols-4 gap-2">
                {XP.map((x, i) => (
                  <motion.div
                    key={x.label}
                    variants={{
                      hidden: { opacity: 0, y: 16 },
                      show: { opacity: 1, y: 0, transition: { ...spring, delay: 0.2 + i * 0.1 } },
                    }}
                    whileHover={{ y: -4, scale: 1.06 }}
                    className="rounded-xl bg-white/[0.04] px-2 py-3 text-center transition-colors hover:bg-accent/10"
                  >
                    <div className="font-display text-2xl font-bold text-accent">
                      <CountUp to={x.xp} prefix="+" />
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-400">{x.label}</div>
                  </motion.div>
                ))}
              </div>
              <p className="mt-4 text-sm text-zinc-400">Reach {rules.trustedXp} XP and you become trusted: your uploads publish straight away.</p>
            </HoverCard>

            <HoverCard className="!p-6">
              <div className="flex items-center gap-2 font-semibold text-white">
                <Users size={18} className="text-accent transition-transform duration-300 group-hover:scale-125" /> Who does what
              </div>
              <ul className="mt-5 space-y-3 text-sm">
                {[
                  { icon: CheckCircle2, who: "Students", what: "share material, vote on uploads, ask and answer in the forum." },
                  {
                    icon: CheckCircle2,
                    who: "CRs",
                    what: "set the subjects, approve uploads, post exams and announcements, and help with forgotten passwords.",
                  },
                  { icon: ShieldCheck, who: "Admin", what: "runs the site, posts important notices and reads every piece of feedback." },
                ].map((r, i) => (
                  <motion.li
                    key={r.who}
                    variants={{
                      hidden: { opacity: 0, x: -16 },
                      show: { opacity: 1, x: 0, transition: { ...spring, delay: 0.25 + i * 0.12 } },
                    }}
                    className="flex gap-3"
                  >
                    <r.icon size={17} className="mt-0.5 shrink-0 text-accent" />
                    <span className="text-zinc-300">
                      <b className="text-white">{r.who}</b> {r.what}
                    </span>
                  </motion.li>
                ))}
              </ul>
            </HoverCard>
          </Section>

          {/* Privacy */}
          <Section>
            <motion.div
              variants={child}
              className="relative flex flex-col items-start gap-4 overflow-hidden rounded-2xl border border-accent/25 bg-accent/[0.06] p-6 sm:flex-row sm:items-center"
            >
              {/* slow shine across the box */}
              <motion.span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-accent/10 to-transparent"
                initial={{ left: "-40%" }}
                animate={{ left: ["-40%", "140%"] }}
                transition={{ duration: 3.5, repeat: Infinity, repeatDelay: 2.5, ease: "easeInOut" }}
              />
              <motion.div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-black"
                animate={{ y: [0, -4, 0] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
              >
                <Lock size={20} aria-hidden="true" />
              </motion.div>
              <div className="relative">
                <div className="font-semibold text-white">Your class only</div>
                <p className="mt-1 text-sm text-zinc-300">
                  Right now PrepTrack is open to the EEE 2024 batch at Amrita. You sign in with your roll number, and each class only ever
                  sees its own materials, forum and leaderboard.
                </p>
              </div>
            </motion.div>
          </Section>

          {/* Final CTA */}
          <Section className="text-center">
            <motion.h2 variants={child} className="text-3xl font-bold uppercase tracking-tight text-white sm:text-4xl">
              {["Prepare.", "Share."].map((w, i) => (
                <motion.span
                  key={w}
                  className="mr-2 inline-block"
                  variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { ...spring, delay: i * 0.15 } } }}
                >
                  {w}
                </motion.span>
              ))}
              <motion.span
                className="inline-block text-accent"
                variants={{
                  hidden: { opacity: 0, scale: 0.4 },
                  show: { opacity: 1, scale: [0.4, 1.2, 1], transition: { duration: 0.6, delay: 0.35 } },
                }}
              >
                Score.
              </motion.span>
            </motion.h2>
            <motion.div variants={child} className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.96 }}>
                {user ? (
                  <Link to="/" className="btn-primary shadow-[0_8px_30px_-8px_rgba(255,214,10,0.6)]">
                    Open PrepTrack {ctaArrow}
                  </Link>
                ) : (
                  <Link to="/signup" className="btn-primary shadow-[0_8px_30px_-8px_rgba(255,214,10,0.6)]">
                    Create your account {ctaArrow}
                  </Link>
                )}
              </motion.div>
              <motion.a
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                href={REPO + "#readme"}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost group"
              >
                <PlayCircle size={16} className="transition-transform duration-300 group-hover:scale-125 group-hover:text-accent" /> Watch the
                demo
              </motion.a>
            </motion.div>
            <motion.p variants={child} className="mt-10 text-xs text-zinc-600">
              PrepTrack · by students, for students
            </motion.p>
          </Section>
        </main>
      </div>
    </MotionConfig>
  );
}
