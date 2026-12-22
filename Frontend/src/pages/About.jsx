import React, { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { MotionConfig, motion, useScroll, useSpring } from "framer-motion";
import { ArrowLeft, ArrowRight, BookOpen, CalendarClock, Download, Flag, MessagesSquare, PlayCircle, ThumbsUp, Trophy, Upload } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useRules } from "../utils/rules.js";
import { Brand } from "../components/NavSidebar.jsx";
import { SHOWCASE } from "../components/AuthShell.jsx";
import AuroraBackground from "../components/AuroraBackground.jsx";
import CircuitCity from "../components/CircuitCity.jsx";

// The public page about PrepTrack: the live board on top, then one wire that is drawn as you scroll and
// powers each feature as it reaches it.

const REPO = "https://github.com/ManishAdithya/PrepTrack";
const ease = [0.16, 1, 0.3, 1];

const FEATURES = [
  { icon: BookOpen, title: "Study materials", text: "Notes, slides and previous year papers, sorted S1 to S6 and then by subject, with search across every semester." },
  { icon: Upload, title: "Share what you have", text: "Pick the semester and subject, add a Drive or OneDrive link. One place instead of ten WhatsApp groups." },
  { icon: CalendarClock, title: "Exam countdown", text: "Your CRs post the exam schedule, and your dashboard counts down to the next exam." },
  { icon: MessagesSquare, title: "Class forum", text: "Ask doubts, answer them, find study partners. Only your class can see it." },
  { icon: Trophy, title: "XP and leaderboard", text: "Earn XP when your uploads go live and climb the class leaderboard. You can hide your name any time." },
  { icon: Download, title: "Install it like an app", text: "Add PrepTrack to your phone's home screen or your laptop. It always opens the latest version." },
];
const XP = [
  { label: "Previous year paper", xp: 15 },
  { label: "Notes", xp: 10 },
  { label: "Slides", xp: 8 },
  { label: "Anything else", xp: 5 },
];

const ROLES = [
  { who: "Students", what: "Share material, vote on uploads, ask and answer in the forum." },
  { who: "CRs", what: "Set the subjects, approve uploads, post exams and announcements, help with forgotten passwords." },
  { who: "Admin", what: "Runs the site, posts important notices and reads every piece of feedback." },
];

// XP per upload as four towers in a row; the taller the tower, the more it earns
const XP_TOWERS = XP.map((x, i) => ({ id: x.label, code: `+${x.xp}`, label: x.label, floors: [8, 5, 4, 2][i], hot: i === 0, x: -4.2 + i * 2.8, z: 4.2 - i * 2.8, w: 2.1 }));

const XP_VIEW = { radius: 7.6, target: [0, 1.8, 0], shift: [0, 0.07], elevation: 28 };

const rise = { initial: { opacity: 0, y: 44 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: 0.35 }, transition: { duration: 0.7, ease } };

function Heading({ children }) {
  return (
    <motion.h2 {...rise} className="text-5xl font-black uppercase leading-none text-white sm:text-7xl">
      {children}
    </motion.h2>
  );
}

function Features() {
  const box = useRef(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 70%", "end 60%"] });
  const drawn = useSpring(scrollYProgress, { stiffness: 120, damping: 26 });
  return (
    <div ref={box} className="relative mt-12 sm:mt-16">
      {/* the wire, and the current running down it */}
      <div aria-hidden className="absolute bottom-0 left-[11px] top-0 w-[3px] bg-ink-600 md:left-1/2 md:-ml-[1.5px]">
        <motion.div className="h-full w-full origin-top bg-accent shadow-[0_0_18px_2px_rgb(var(--accent)/0.6)]" style={{ scaleY: drawn }} />
      </div>
      <ul className="space-y-10 md:space-y-0">
        {FEATURES.map((f, i) => {
          const right = i % 2 === 1;
          return (
            <motion.li
              key={f.title}
              initial="off"
              whileInView="on"
              viewport={{ once: true, amount: 0.6 }}
              className={`relative pl-12 md:w-1/2 md:py-7 ${right ? "md:ml-auto md:pl-20" : "md:pl-0 md:pr-20 md:text-right"}`}
            >
              {/* solder pad on the wire, and the short trace out to the text */}
              <motion.span
                aria-hidden
                variants={{ off: { backgroundColor: "#02110E", borderColor: "#134338" }, on: { backgroundColor: "#FFB270", borderColor: "#FFE0C2", transition: { delay: 0.1 } } }}
                className={`absolute left-0 top-1 h-6 w-6 rounded-full border-4 md:top-8 ${right ? "md:-left-3" : "md:left-auto md:-right-3"}`}
              />
              <motion.span
                aria-hidden
                variants={{ off: { scaleX: 0 }, on: { scaleX: 1, transition: { duration: 0.35, delay: 0.15 } } }}
                className={`absolute top-[43px] hidden h-[3px] w-12 bg-accent md:block ${right ? "left-3 origin-left" : "right-3 origin-right"}`}
              />
              <motion.div variants={{ off: { opacity: 0, x: right ? 40 : -40 }, on: { opacity: 1, x: 0, transition: { duration: 0.6, ease, delay: 0.25 } } }}>
                <h3 className={`flex items-center gap-3 text-3xl font-extrabold text-white sm:text-4xl ${right ? "" : "md:flex-row-reverse"}`}>
                  <f.icon size={26} className="shrink-0 text-accent" aria-hidden="true" /> {f.title}
                </h3>
                <p className={`mt-2 max-w-md leading-relaxed text-zinc-300 ${right ? "" : "md:ml-auto"}`}>{f.text}</p>
              </motion.div>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

export default function About() {
  const { user } = useAuth();
  const rules = useRules();
  const view = useMemo(() => (window.innerWidth >= 1024 ? { radius: 10.4, shift: [0.25, 0.05] } : { radius: 9, shift: [0, 0.03] }), []);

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
      <div className="relative min-h-screen overflow-x-clip text-zinc-100">
        <AuroraBackground />

        <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 pt-5 sm:px-8 lg:pt-8">
          <Link to={home} aria-label="PrepTrack home">
            <Brand subtitle="EEE · Amrita" />
          </Link>
          <Link to={home} className="group inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-accent">
            <ArrowLeft size={15} className="transition-transform group-hover:-translate-x-1" />
            {user ? "Back to the app" : "Back to sign in"}
          </Link>
        </header>

        {/* Hero */}
        <section className="relative lg:min-h-[calc(100vh-80px)]">
          <div className="h-[340px] sm:h-[440px] lg:absolute lg:inset-0 lg:-top-20 lg:h-auto" aria-hidden="true">
            <CircuitCity nodes={SHOWCASE} view={view} labels={false} className="h-full" />
            <div className="absolute inset-0 hidden lg:block" style={{ background: "linear-gradient(90deg, #031713 0%, rgba(3,23,19,0.92) 34%, rgba(3,23,19,0) 60%)" }} />
          </div>
          <div className="relative z-10 mx-auto max-w-7xl px-4 pb-10 sm:px-8 lg:pointer-events-none lg:pt-[9vh]">
            <motion.h1 {...rise} animate={rise.whileInView} className="max-w-[11ch] text-[3.6rem] text-white sm:text-8xl lg:text-[clamp(4.2rem,5.8vw,7rem)]">
              Everything your class needs for exams, <span className="mt-[0.08em] block text-accent sm:whitespace-nowrap">in one place.</span>
            </motion.h1>
            <motion.p {...rise} animate={rise.whileInView} transition={{ duration: 0.7, delay: 0.15, ease }} className="mt-6 max-w-md text-base leading-relaxed text-zinc-300 sm:text-lg">
              PrepTrack is a study platform for one college class. Notes, slides, previous year papers and exam dates, shared by the
              students themselves and checked by the class.
            </motion.p>
            <motion.div {...rise} animate={rise.whileInView} transition={{ duration: 0.7, delay: 0.25, ease }} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 lg:pointer-events-auto">
              <Link to={user ? "/" : "/signup"} className="btn-primary group !px-6 !py-3.5 text-base">
                {user ? "Open PrepTrack" : "Sign up free"} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              {!user && (
                <Link to="/login" className="text-sm font-semibold text-white underline decoration-accent decoration-2 underline-offset-4">
                  I already have an account
                </Link>
              )}
            </motion.div>
          </div>
        </section>

        <main className="relative mx-auto max-w-6xl space-y-28 px-4 pb-20 pt-16 sm:space-y-40 sm:px-8 sm:pt-28">
          <section>
            <Heading>What you get</Heading>
            <Features />
          </section>

          {/* How uploads stay useful */}
          <section>
            <Heading>How uploads stay useful</Heading>
            <ol className="relative mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              <motion.span
                aria-hidden
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true, amount: 1 }}
                transition={{ duration: 1.4, ease: "easeInOut" }}
                className="absolute left-0 top-[34px] hidden h-[3px] w-[78%] origin-left bg-accent shadow-[0_0_16px_1px_rgb(var(--accent)/0.5)] md:block"
              />
              {STEPS.map((s, i) => (
                <motion.li
                  key={s.title}
                  initial={{ opacity: 0, y: -60, rotateX: 40 }}
                  whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ type: "spring", stiffness: 170, damping: 17, delay: i * 0.35 }}
                  className="relative"
                >
                  <span className="grid h-[70px] w-[70px] place-items-center rounded-lg border border-white/20 bg-[#0b1210] text-accent shadow-[0_14px_30px_-10px_#000]">
                    <s.icon size={28} aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-3xl font-extrabold text-white">{s.title}</h3>
                  <p className="mt-2 max-w-sm leading-relaxed text-zinc-300">{s.text}</p>
                </motion.li>
              ))}
            </ol>
          </section>

          {/* XP */}
          <section className="grid items-center gap-8 lg:grid-cols-[1fr,1.35fr]">
            <div>
              <Heading>Sharing earns XP</Heading>
              <motion.p {...rise} className="mt-5 max-w-md leading-relaxed text-zinc-300">
                You earn it when an upload goes live, and it moves you up the class ranks. Reach{" "}
                <b className="text-accent">{rules.trustedXp} XP</b> and you're trusted: your uploads go live instantly.
              </motion.p>
            </div>
            <CircuitCity nodes={XP_TOWERS} view={XP_VIEW} centre={false} className="-mx-4 h-[340px] sm:h-[430px]" />
          </section>

          {/* Who does what */}
          <section>
            <Heading>Who runs it</Heading>
            <dl className="mt-10">
              {ROLES.map((r, i) => (
                <motion.div key={r.who} {...rise} transition={{ duration: 0.6, delay: i * 0.1, ease }} className="grid gap-1 border-t border-white/20 py-6 md:grid-cols-[16rem,1fr] md:items-baseline">
                  <dt className="font-display text-4xl font-extrabold text-accent">{r.who}</dt>
                  <dd className="max-w-xl text-lg leading-relaxed text-zinc-200">{r.what}</dd>
                </motion.div>
              ))}
            </dl>
            <motion.div {...rise} className="glass current current-on mt-6 p-6 sm:p-8">
              <h3 className="text-3xl font-extrabold text-white">Your class only</h3>
              <p className="mt-2 max-w-2xl leading-relaxed text-zinc-300">
                Right now PrepTrack is open to the EEE 2024 batch at Amrita. You sign in with your roll number, and each class only ever sees its
                own materials, forum and leaderboard.
              </p>
            </motion.div>
          </section>

          {/* Sign-off */}
          <section>
            <h2 className="text-[4.6rem] font-black uppercase leading-none text-white sm:text-[9rem]">
              {["Prepare.", "Share.", "Score."].map((w, i) => (
                <motion.span key={w} {...rise} transition={{ duration: 0.7, delay: i * 0.14, ease }} className={`block ${i === 2 ? "text-accent" : ""}`}>
                  {w}
                </motion.span>
              ))}
            </h2>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link to={user ? "/" : "/signup"} className="btn-primary group !px-6 !py-3.5 text-base">
                {user ? "Open PrepTrack" : "Create your account"} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              <a href={REPO + "#readme"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-accent">
                <PlayCircle size={17} /> Watch the demo
              </a>
            </div>
            <p className="mt-10 text-sm text-zinc-400">Made by students, for students</p>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}
