import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { BarChart3, CalendarRange, Eye, Library, ListChecks, Repeat2, Rocket, Sparkles, Target, Upload } from "lucide-react";
import LaunchCountdown from "./LaunchCountdown.jsx";
import { HintCard, LensMark } from "./PyqLensHint.jsx";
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

// Background: a faint grid fading out from the top-right, and one slow yellow glow
function Backdrop({ reduce }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          maskImage: "radial-gradient(120% 80% at 85% 0%, black 0%, transparent 65%)",
          WebkitMaskImage: "radial-gradient(120% 80% at 85% 0%, black 0%, transparent 65%)",
        }}
      />
      <motion.div
        className="absolute -right-24 -top-32 h-80 w-80 rounded-full sm:h-[28rem] sm:w-[28rem]"
        style={{ background: "radial-gradient(circle, rgba(255,214,10,0.22) 0%, rgba(255,214,10,0) 65%)" }}
        animate={reduce ? undefined : { x: [0, -30, 0], y: [0, 20, 0], scale: [1, 1.08, 1] }}
        transition={reduce ? undefined : { duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* a thin light that sweeps along the top edge every few seconds */}
      {!reduce && (
        <motion.div
          className="absolute top-0 h-px w-1/3 bg-gradient-to-r from-transparent via-accent to-transparent"
          initial={{ left: "-35%" }}
          animate={{ left: "110%" }}
          transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 5, ease: "easeInOut" }}
        />
      )}
    </div>
  );
}

function Badge({ children, pulse }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/[0.08] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-accent sm:text-[11px]">
      {pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
        </span>
      )}
      {children}
    </span>
  );
}

// The product lockup: "PrepTrack Intelligence", powered by PYQ Lens. The headline act of the card.
function Brand({ reduce }) {
  return (
    <div className="flex items-center gap-4 sm:gap-5">
      <span className="relative shrink-0">
        <span className="absolute inset-[-14px] rounded-full bg-accent/25 blur-2xl" aria-hidden="true" />
        <span className="relative hidden sm:block">
          <LensMark size={64} reduce={reduce} />
        </span>
        <span className="relative sm:hidden">
          <LensMark size={50} reduce={reduce} />
        </span>
      </span>
      <div className="min-w-0">
        <div className="font-display text-[30px] font-bold leading-[1.02] tracking-tight text-white sm:text-[44px]">
          PrepTrack{" "}
          <motion.span
            className="inline-block bg-clip-text text-transparent"
            style={{
              backgroundImage: "linear-gradient(110deg, #E6B800 0%, #FFD60A 30%, #FFF6C2 48%, #FFD60A 62%, #E6B800 100%)",
              backgroundSize: "220% 100%",
              backgroundPosition: "100% 0",
              filter: "drop-shadow(0 0 22px rgba(255,214,10,0.35))",
            }}
            animate={reduce ? undefined : { backgroundPosition: ["100% 0", "-120% 0"] }}
            transition={reduce ? undefined : { duration: 3.6, repeat: Infinity, repeatDelay: 2.4, ease: "easeInOut" }}
          >
            Intelligence
          </motion.span>
        </div>
        <div className="mt-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500 sm:text-xs">
          Powered by
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/[0.1] px-2.5 py-1 normal-case tracking-normal text-accent shadow-[0_0_18px_-4px_rgba(255,214,10,0.5)]">
            <Sparkles size={12} aria-hidden="true" />
            <span className="font-display text-[13px] font-bold sm:text-sm">PYQ Lens</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function Expectations({ reduce }) {
  return (
    <motion.section variants={reveal} aria-labelledby="pyq-expect">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h3 id="pyq-expect" className="font-display text-lg font-bold text-white">What to expect</h3>
        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Upcoming</span>
      </div>
      <motion.ul variants={stagger} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {EXPECT.map(({ icon: Icon, title, text }) => (
          <motion.li
            key={title}
            variants={reveal}
            whileHover={reduce ? undefined : { y: -3 }}
            className="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900/80 p-4 transition-colors hover:border-accent/40"
          >
            <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: "radial-gradient(80% 60% at 0% 0%, rgba(255,214,10,0.08), transparent 70%)" }} />
            <div className="relative flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Icon size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">{title}</div>
                <p className="mt-0.5 text-[13px] leading-relaxed text-zinc-400">{text}</p>
              </div>
            </div>
          </motion.li>
        ))}
      </motion.ul>
    </motion.section>
  );
}

function Contribute({ onContribute }) {
  return (
    <motion.section variants={reveal} className="relative overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-accent/[0.10] via-accent/[0.03] to-transparent p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold text-white">Better preparation starts with better contributions.</h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-zinc-300">
            Have previous-year question papers? Share them with your classmates and help us build a more comprehensive analysis for everyone.
          </p>
        </div>
        <button onClick={onContribute} className="btn-primary shrink-0 self-start sm:self-center">
          <Upload size={16} aria-hidden="true" /> Contribute PYQs
        </button>
      </div>
    </motion.section>
  );
}

function Teaser({ status, skewMs, onZero, onContribute, reduce }) {
  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[1.05fr,1fr] lg:items-start lg:gap-10">
        <motion.div variants={stagger} className="min-w-0">
          <motion.div variants={reveal}>
            <Brand reduce={reduce} />
          </motion.div>
          <motion.div variants={reveal} className="mt-7">
            <Badge pulse={!reduce}>Coming soon · Exclusive to PrepTrack</Badge>
          </motion.div>
          <motion.h2 variants={reveal} className="mt-4 font-display text-[26px] font-bold leading-[1.08] tracking-tight text-white sm:text-[34px]">
            Know what to study.
            <br />
            <span className="text-zinc-400">Know what to prioritize.</span>
          </motion.h2>
          <motion.p variants={reveal} className="mt-4 max-w-xl text-[15px] leading-relaxed text-zinc-300">
            Introducing intelligent previous-year question paper analysis, exclusively for your mid-semester and end-semester examinations. Discover frequently repeated questions, important topics, historical examination patterns and smarter revision priorities, all within PrepTrack.
          </motion.p>
        </motion.div>

        <motion.div variants={reveal} className="min-w-0 rounded-3xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-sm sm:p-6">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
            <Rocket size={14} className="text-accent" aria-hidden="true" />
            Launching on January 25th, 2027
          </div>
          <div className="mt-4">
            <LaunchCountdown target={Date.parse(status.launchAt) || LAUNCH_AT} skewMs={skewMs} onZero={onZero} />
          </div>
          <p className="mt-5 border-t border-white/[0.06] pt-4 font-display text-base font-semibold text-white">
            Don't just study harder. <span className="text-accent">Study smarter.</span>
          </p>
        </motion.div>
      </div>

      <Expectations reduce={reduce} />
      <Contribute onContribute={onContribute} />
    </>
  );
}

// After the launch time, before the owner has switched it on (or after switching it off again)
function Launching({ onContribute, reduce }) {
  return (
    <>
      <motion.div variants={stagger} className="max-w-2xl">
        <motion.div variants={reveal}>
          <Brand reduce={reduce} />
        </motion.div>
        <motion.div variants={reveal} className="mt-7">
          <Badge pulse={!reduce}>Launching shortly · Exclusive to PrepTrack</Badge>
        </motion.div>
        <motion.h2 variants={reveal} className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
          The final checks are underway.
        </motion.h2>
        <motion.p variants={reveal} className="mt-3 text-[15px] leading-relaxed text-zinc-300">
          PYQ Lens will open here as soon as it's ready. Every analysis is checked before you see it, so it's worth the short wait. Nothing for you to do — this card updates on its own.
        </motion.p>
      </motion.div>
      <Contribute onContribute={onContribute} />
    </>
  );
}

// Released by the owner. The analysis screens are Phase 2 (docs/PYQ_LENS.md); until they ship,
// this says so honestly instead of showing anything made up.
function Live({ onContribute, reduce }) {
  return (
    <>
      <motion.div variants={stagger} className="max-w-2xl">
        <motion.div variants={reveal}>
          <Brand reduce={reduce} />
        </motion.div>
        <motion.div variants={reveal} className="mt-7">
          <Badge pulse={!reduce}>Now live · Exclusive to PrepTrack</Badge>
        </motion.div>
        <motion.h2 variants={reveal} className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
          PYQ Lens is here.
        </motion.h2>
        <motion.p variants={reveal} className="mt-3 text-[15px] leading-relaxed text-zinc-300">
          Subject analyses appear here as soon as each one has been verified.
        </motion.p>
      </motion.div>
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
      className="relative overflow-hidden rounded-3xl border border-white/10 bg-ink-950 p-5 sm:p-8"
    >
      <Backdrop reduce={reduce} />
      {status.preview && (
        <div className="relative mb-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-zinc-300">
          <Eye size={14} className="text-accent" aria-hidden="true" />
          Owner preview of the “{status.state}” state. Students see what the server decides.
        </div>
      )}
      <div className="relative space-y-8 sm:space-y-10">
        <Body status={status} skewMs={skewMs} onZero={onZero} onContribute={contribute} reduce={reduce} />
      </div>
      <div className="relative mt-6 flex items-center gap-1.5 text-[11px] text-zinc-600">
        <Sparkles size={12} aria-hidden="true" />
        Patterns from past papers, not predictions. Cover the whole syllabus first.
      </div>
    </motion.section>
  );
}
