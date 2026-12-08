import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { getLensStatus, trackImpressionOnce } from "../../utils/pyqLens.js";

// The small "reveal coming soon" hint at the very top of the student dashboard (state "hint").
// A hint only: no features, no date, no video. The owner reveals the full teaser later from the
// owner dashboard, and then this hint makes way for it.

// The lens mark: a ring with a slowly turning dashed orbit and a crosshair
export function LensMark({ size = 40, reduce }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden="true">
      <motion.svg
        viewBox="0 0 40 40"
        className="absolute inset-0 h-full w-full"
        animate={reduce ? undefined : { rotate: 360 }}
        transition={reduce ? undefined : { duration: 18, ease: "linear", repeat: Infinity }}
      >
        <circle cx="20" cy="20" r="18.5" fill="none" stroke="#FFD60A" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 4" />
      </motion.svg>
      <svg viewBox="0 0 40 40" className="h-full w-full">
        <circle cx="20" cy="20" r="11" fill="#0F0F12" stroke="#FFD60A" strokeWidth="2" />
        <path d="M20 13v4M20 23v4M13 20h4M23 20h4" stroke="#FFD60A" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="20" cy="20" r="1.6" fill="#FFD60A" />
      </svg>
    </span>
  );
}

// "Teaser reveal coming soon" with three softly blinking dots
function Dots({ reduce }) {
  if (reduce) return <span aria-hidden="true">…</span>;
  return (
    <span className="inline-flex gap-[3px] pl-0.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="inline-block h-[3px] w-[3px] translate-y-[1px] rounded-full bg-current"
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.2, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

export function HintCard({ preview = false, reduce: reduceProp }) {
  const reduceMotion = useReducedMotion();
  const reduce = reduceProp ?? reduceMotion;
  return (
    <motion.section
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      aria-label="PYQ Lens × PrepTrack: teaser reveal coming soon"
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-ink-950 px-4 py-3.5 sm:px-5 sm:py-4"
    >
      {/* a soft glow behind the lens, and a scan line that sweeps the card like a lens reading a page */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-10 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full" style={{ background: "radial-gradient(circle, rgba(255,214,10,0.16) 0%, rgba(255,214,10,0) 65%)" }} />
        {!reduce && (
          <motion.div
            className="absolute inset-y-0 w-24"
            style={{ background: "linear-gradient(90deg, rgba(255,214,10,0) 0%, rgba(255,214,10,0.07) 45%, rgba(255,214,10,0.55) 50%, rgba(255,214,10,0.07) 55%, rgba(255,214,10,0) 100%)" }}
            initial={{ left: "-20%" }}
            animate={{ left: "110%" }}
            transition={{ duration: 3.6, repeat: Infinity, repeatDelay: 4, ease: "easeInOut", delay: 0.8 }}
          />
        )}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
      </div>

      <div className="relative flex items-center gap-3.5">
        <LensMark size={40} reduce={reduce} />
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
            PYQ Lens <span className="font-normal text-accent/60">×</span> PrepTrack
          </div>
          <p className="mt-0.5 font-display text-[15px] font-semibold leading-snug text-white sm:text-base">Something smarter is coming to your exam prep.</p>
          <p className="mt-0.5 flex items-center text-xs text-zinc-400">
            Teaser reveal coming soon
            <Dots reduce={reduce} />
          </p>
        </div>
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-accent/30 bg-accent/[0.08] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-accent min-[380px]:inline-flex">
          <span className="relative flex h-1.5 w-1.5">
            {!reduce && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />}
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
          </span>
          Soon
        </span>
      </div>
      {preview && <p className="relative mt-3 border-t border-white/[0.06] pt-2 text-[11px] text-zinc-500">Owner preview: students see this at the very top of their dashboard.</p>}
    </motion.section>
  );
}

// On the dashboard: shows the hint only while the server says "hint"
export default function PyqLensHint() {
  const [state, setState] = useState(null);
  const box = useRef(null);

  useEffect(() => {
    let alive = true;
    getLensStatus()
      .then((d) => alive && setState(d.state))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // counted once per app session, when it is actually on screen
  useEffect(() => {
    if (state !== "hint" || !box.current) return undefined;
    if (!("IntersectionObserver" in window)) {
      trackImpressionOnce("hint_impression");
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackImpressionOnce("hint_impression");
          io.disconnect();
        }
      },
      { threshold: 0.5 }
    );
    io.observe(box.current);
    return () => io.disconnect();
  }, [state]);

  if (state !== "hint") return null;
  return (
    <div ref={box}>
      <HintCard />
    </div>
  );
}
