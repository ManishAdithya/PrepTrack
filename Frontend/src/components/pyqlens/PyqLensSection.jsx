import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { BarChart3, CalendarRange, Eye, Library, ListChecks, Repeat2, Target, Upload } from "lucide-react";
import LaunchCountdown from "./LaunchCountdown.jsx";
import { HintCard } from "./PyqLensHint.jsx";
import Processor from "./Processor.jsx";
import { LAUNCH_AT, contributeUrl, getLensStatus, trackImpressionOnce, trackPyqLens } from "../../utils/pyqLens.js";

// PYQ Lens × PrepTrack on the student dashboard (docs/PYQ_LENS.md).
// The server says which state to show (teaser / launching / live / hidden); the countdown only counts.
// Loaded lazily, so the dashboard's first paint doesn't wait for it.

const EXPECT = [
  { icon: Repeat2, title: "Frequently Repeated Questions", text: "Discover questions and concepts that have appeared repeatedly." },
  { icon: Target, title: "Topic Priority Analysis", text: "Understand which topics have historically received more attention." },
  { icon: BarChart3, title: "Unit-wise Weightage", text: "Explore historical marks distribution across syllabus units." },
  { icon: CalendarRange, title: "Examination Trends", text: "Identify recurring patterns across previous examination years." },
  { icon: Library, title: "Intelligent Question Bank", text: "Explore extracted questions organized by topic, year and marks." },
  { icon: ListChecks, title: "Personal Revision Checklist", text: "Organize and track your examination preparation." },
];

const ease = [0.22, 1, 0.36, 1];
const reveal = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease } },
};
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } } };

// The product lockup, the headline act of the card: PrepTrack Intelligence, powered by PYQ Lens
function Brand({ reduce }) {
  return (
    <motion.div variants={reveal}>
      <div className="font-display font-black uppercase leading-[0.9] text-white">
        <span className="block text-[min(9.6cqw,3.9rem)]">PrepTrack</span>
        <motion.span
          className="-ml-[0.02em] block w-fit bg-clip-text pb-[0.04em] mt-[0.05em] text-[min(15cqw,6.9rem)] text-transparent"
          style={{
            backgroundImage: "linear-gradient(110deg, #FFD60A 0%, #FFD60A 38%, #FFF6C2 50%, #FFD60A 62%, #FFD60A 100%)",
            backgroundSize: "220% 100%",
            backgroundPosition: "100% 0",
          }}
          animate={reduce ? undefined : { backgroundPosition: ["100% 0", "-120% 0"] }}
          transition={reduce ? undefined : { duration: 2.6, repeat: Infinity, repeatDelay: 3.4, ease: "easeInOut" }}
        >
          Intelligence
        </motion.span>
      </div>
      <div className="mt-2 text-sm text-zinc-300">
        Powered by <span className="font-display text-lg font-extrabold text-accent">PYQ Lens</span>
      </div>
    </motion.div>
  );
}

// Top of every state: the lockup and the message, beside (on phones, below) the live processor
function Hero({ mode, status, title, soft, children, reduce }) {
  return (
    <div className="relative lg:min-h-[600px]">
      <Processor mode={mode} className="relative h-[380px] sm:h-[440px] lg:absolute lg:inset-0 lg:h-auto" />
      {/* keeps the words readable where the board runs behind them */}
      <div className="pointer-events-none absolute inset-0 hidden lg:block" style={{ background: "linear-gradient(90deg, #02110e 0%, rgba(2,17,14,0.94) 34%, rgba(2,17,14,0) 60%)" }} aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 top-[260px] h-[120px] bg-gradient-to-b from-transparent to-ink-900 sm:top-[320px] lg:hidden" aria-hidden="true" />
      <motion.div variants={stagger} className="relative -mt-10 px-5 sm:px-8 lg:mt-0 pb-10 lg:max-w-[640px] lg:pt-10">
        <Brand reduce={reduce} />
        <motion.p variants={reveal} className="mt-7 flex items-center gap-2.5 text-sm font-semibold text-accent">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            {!reduce && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />}
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
          </span>
          {status}
        </motion.p>
        <motion.h2 variants={reveal} className="mt-2 text-balance font-display text-4xl font-extrabold leading-[1.04] text-white sm:text-5xl">
          {title}
          {soft && <span className="block text-zinc-400">{soft}</span>}
        </motion.h2>
        <motion.p variants={reveal} className="mt-4 max-w-[29rem] text-[15px] leading-relaxed text-zinc-300">{children}</motion.p>
      </motion.div>
    </div>
  );
}

// What it will do: six outputs wired to one line. The current runs along it as the list comes into view,
// down the left side on phones, along the top of each row on wider screens.
function Expectations({ reduce }) {
  const view = { once: true, margin: "0px 0px -12% 0px" };
  return (
    <section aria-labelledby="pyq-expect" className="px-5 sm:px-8">
      <h3 id="pyq-expect" className="font-display text-4xl font-black text-white sm:text-5xl">What to expect</h3>
      <ul className="mt-7 grid sm:grid-cols-2 lg:grid-cols-3">
        {EXPECT.map(({ icon: Icon, title, text }, i) => {
          const wire = reduce ? {} : { initial: { scaleX: 0, scaleY: 0 }, whileInView: { scaleX: 1, scaleY: 1 }, viewport: view, transition: { duration: 0.55, delay: (i % 3) * 0.28, ease: "easeInOut" } };
          return (
            <li key={title} className="group relative pb-8 pl-9 sm:pb-9 sm:pl-0 sm:pr-7 sm:pt-9">
              <span className="absolute bottom-0 left-[7px] top-2 w-0.5 bg-white/10 group-last:hidden sm:inset-x-0 sm:bottom-auto sm:top-[7px] sm:h-0.5 sm:w-auto sm:group-last:block" aria-hidden="true">
                <motion.span {...wire} className="absolute inset-0 origin-top-left bg-accent/70" />
              </span>
              <motion.span
                {...(reduce ? {} : { initial: { scale: 0.4, opacity: 0.2 }, whileInView: { scale: 1, opacity: 1 }, viewport: view, transition: { delay: (i % 3) * 0.28 + 0.1, type: "spring", stiffness: 420, damping: 18 } })}
                className="absolute left-0 top-0.5 h-4 w-4 rounded-full border-2 border-accent bg-ink-900 shadow-[0_0_14px_rgba(255,214,10,0.55)] transition-colors group-hover:bg-accent sm:top-0"
                aria-hidden="true"
              />
              <div className="flex items-center gap-2.5 font-display text-2xl font-extrabold leading-tight text-white">
                <Icon size={20} className="shrink-0 text-accent" aria-hidden="true" />
                {title}
              </div>
              <p className="mt-1.5 max-w-[19rem] text-[15px] leading-relaxed text-zinc-300">{text}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Contribute({ onContribute }) {
  return (
    <section className="mx-5 flex flex-col gap-5 border-t border-white/10 pt-7 sm:mx-8 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <h3 className="text-balance font-display text-3xl font-extrabold leading-tight text-white">Better preparation starts with better contributions.</h3>
        <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
          Have previous-year question papers? Share them with your classmates and help us build a more comprehensive analysis for everyone.
        </p>
      </div>
      <button onClick={onContribute} className="btn-primary shrink-0 self-start lg:self-center">
        <Upload size={16} aria-hidden="true" /> Contribute PYQs
      </button>
    </section>
  );
}

function Teaser({ status, skewMs, onZero, onContribute, reduce }) {
  return (
    <>
      <Hero mode="teaser" status="Coming soon, exclusive to PrepTrack" title="Know what to study." soft="Know what to prioritize." reduce={reduce}>
        Introducing intelligent previous-year question paper analysis, exclusively for your mid-semester and end-semester examinations. Discover frequently repeated questions, important topics, historical examination patterns and smarter revision priorities, all within PrepTrack.
      </Hero>
      <section className="border-y border-white/10 bg-ink-950/60 px-5 py-7 sm:px-8 lg:flex lg:items-end lg:justify-between lg:gap-10">
        <div>
          <p className="mb-3 text-[15px] font-semibold text-white">Launching on January 25th, 2027</p>
          <LaunchCountdown target={Date.parse(status.launchAt) || LAUNCH_AT} skewMs={skewMs} onZero={onZero} />
        </div>
        <p className="mt-6 text-balance font-display text-3xl font-extrabold leading-[1.05] text-white sm:text-4xl lg:mb-6 lg:max-w-[15rem] lg:text-right">
          Don't just study harder. <span className="text-accent">Study smarter.</span>
        </p>
      </section>
      <Expectations reduce={reduce} />
      <Contribute onContribute={onContribute} />
    </>
  );
}

// After the launch time, before the owner has switched it on (or after switching it off again)
function Launching({ onContribute, reduce }) {
  return (
    <>
      <Hero mode="launching" status="Launching shortly, exclusive to PrepTrack" title="The final checks are underway." reduce={reduce}>
        PYQ Lens will open here as soon as it's ready. Every analysis is checked before you see it, so it's worth the short wait. Nothing for you to do: this card updates on its own.
      </Hero>
      <Contribute onContribute={onContribute} />
    </>
  );
}

// Released by the owner. The analysis screens are Phase 2 (docs/PYQ_LENS.md); until they ship,
// this says so honestly instead of showing anything made up.
function Live({ onContribute, reduce }) {
  return (
    <>
      <Hero mode="live" status="Now live, exclusive to PrepTrack" title="PYQ Lens is here." reduce={reduce}>
        Subject analyses appear here as soon as each one has been verified.
      </Hero>
      <Contribute onContribute={onContribute} />
    </>
  );
}

export default function PyqLensSection({ semester, preview }) {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [status, setStatus] = useState(null);
  const [skewMs, setSkewMs] = useState(0);
  const box = useRef(null);
  const seenState = useRef(null);

  const load = useCallback(
    async (fresh = true) => {
      try {
        const data = await getLensStatus(preview, { fresh });
        setSkewMs(data.skewMs);
        setStatus(data);
        return data;
      } catch {
        return null; // the dashboard works without this card
      }
    },
    [preview]
  );

  useEffect(() => {
    load(false); // shares the request the hint at the top of the dashboard made
  }, [load]);

  // The countdown hit zero: ask the server what to show now. If it still says "teaser"
  // (clocks a few seconds apart), show "launching shortly" and ask again shortly after.
  const tries = useRef(0);
  const onZero = useCallback(async () => {
    const data = await load();
    if (data?.state === "teaser" && tries.current < 6) {
      tries.current += 1;
      setStatus((s) => (s ? { ...s, state: "launching" } : s));
      setTimeout(onZero, 5000 * tries.current);
    }
  }, [load]);

  // While launching, check again when the app comes back to the foreground and every few minutes
  useEffect(() => {
    if (status?.state !== "launching" || preview) return undefined;
    const again = () => document.visibilityState === "visible" && load();
    const t = setInterval(again, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", again);
    };
  }, [status?.state, preview, load]);

  // Count the card as seen once it is actually on screen (once per app session; never in the owner's preview)
  useEffect(() => {
    if (!status || status.state === "hidden" || status.preview || !box.current) return undefined;
    if (seenState.current === status.state) return undefined;
    const el = box.current;
    const fire = () => {
      seenState.current = status.state;
      if (status.state === "teaser") trackImpressionOnce();
      else trackPyqLens("launch_view");
    };
    if (!("IntersectionObserver" in window)) {
      fire();
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          fire();
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [status]);

  const contribute = () => {
    if (status?.preview) return; // the owner's preview: students go to the PYQ upload form
    trackPyqLens("contribute_click");
    navigate(contributeUrl(semester));
  };

  if (!status || status.state === "hidden") return null;
  // the small hint lives at the top of the dashboard (PyqLensHint); here only in the owner's preview
  if (status.state === "hint") return status.preview ? <HintCard preview reduce={reduce} /> : null;
  const Body = status.state === "live" ? Live : status.state === "launching" ? Launching : Teaser;

  return (
    <motion.section
      ref={box}
      key={status.state}
      variants={stagger}
      initial="hidden"
      animate="show"
      aria-label="PrepTrack Intelligence, powered by PYQ Lens"
      style={{ containerType: "inline-size" }}
      className="volt current current-on relative overflow-hidden rounded-3xl border border-white/10 bg-ink-900"
    >
      {status.preview && (
        <div className="relative z-10 flex items-center gap-2 border-b border-white/10 bg-ink-950/80 px-5 py-2.5 text-xs text-zinc-300 sm:px-8">
          <Eye size={14} className="text-accent" aria-hidden="true" />
          Owner preview of the “{status.state}” state. Students see what the server decides.
        </div>
      )}
      <div className="relative space-y-10 sm:space-y-12 [&>div+section]:!mt-0">
        <Body status={status} skewMs={skewMs} onZero={onZero} onContribute={contribute} reduce={reduce} />
      </div>
      <p className="relative px-5 pb-6 pt-7 text-sm text-zinc-400 sm:px-8">Patterns from past papers, not predictions. Cover the whole syllabus first.</p>
    </motion.section>
  );
}
