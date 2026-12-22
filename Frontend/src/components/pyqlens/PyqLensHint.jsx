import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { getLensStatus, trackImpressionOnce } from "../../utils/pyqLens.js";

// The small "reveal coming soon" hint near the top of the student dashboard (state "hint").
// A hint only: no features, no date, no video. The owner reveals the full teaser later from the
// owner dashboard, and then this hint makes way for it.

// The Intelligence processor, drawn in CSS 3D: a sealed chip whose lid lifts now and then and lets light out
export function ChipMark({ size = 72 }) {
  const pins = "repeating-linear-gradient(90deg, transparent 0 6%, #b9c4be 6% 11%)";
  return (
    <span className="grid shrink-0 place-items-center" style={{ width: size * 1.45, height: size * 1.3, "--s": `${size}px` }} aria-hidden="true">
      <span className="chip3d relative block" style={{ width: size, height: size }}>
        <span style={{ inset: "4% -9%", backgroundImage: pins, backgroundSize: "100% 100%", transform: "rotate(90deg)", borderRadius: 0 }} />
        <span style={{ inset: "4% -9%", backgroundImage: pins, backgroundSize: "100% 100%", borderRadius: 0, clipPath: "none" }} />
        {[0.02, 0.05, 0.08, 0.11, 0.14].map((z) => (
          <span key={z} style={{ background: "#071411", transform: `translateZ(calc(var(--s) * ${z}))` }} />
        ))}
        <span className="chip3d-light bg-accent" />
        <span className="chip3d-lid" style={{ background: "#06110e" }}>
          {[0.03, 0.06, 0.09].map((z) => (
            <span key={z} style={{ background: "#0a1a16", transform: `translateZ(calc(var(--s) * ${z}))` }} />
          ))}
          <span className="grid place-items-center border border-white/15" style={{ background: "linear-gradient(135deg, #16302a, #081511 60%)", transform: "translateZ(calc(var(--s) * 0.12))" }}>
            <svg viewBox="0 0 40 40" className="h-[74%] w-[74%] -rotate-45">
              <circle cx="20" cy="20" r="18" fill="none" stroke="#FFD60A" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="2 3.6" />
              <circle cx="20" cy="20" r="11.5" fill="#02110E" stroke="#FFD60A" strokeWidth="2.4" />
              <path d="M20 12.5v4.5M20 23v4.5M12.5 20h4.5M23 20h4.5" stroke="#FFD60A" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </span>
        </span>
      </span>
    </span>
  );
}

// wires leaving the chip and running off the card, with a pulse each time the lid opens
const WIRES = ["M0 46H250l26-26H1200", "M0 60H1200", "M0 74H310l26 26H1200"];

// "Teaser reveal coming soon" with three softly blinking dots
function Dots({ reduce }) {
  if (reduce) return <span aria-hidden="true">…</span>;
  return (
    <span className="inline-flex gap-[3px] pl-0.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="inline-block h-[3px] w-[3px] translate-y-[5px] rounded-full bg-current"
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
      className="volt current current-on relative overflow-hidden rounded-2xl border border-white/10 bg-ink-900"
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0" style={{ background: "radial-gradient(420px 220px at 90px 50%, rgba(255,214,10,0.2), rgba(255,214,10,0) 70%)" }} />
        <svg className="absolute left-24 top-1/2 h-[120px] w-[1200px] -translate-y-1/2 sm:left-36" viewBox="0 0 1200 120" fill="none">
          {WIRES.map((d) => (
            <g key={d}>
              <path d={d} stroke="#FFD60A" strokeOpacity="0.32" strokeWidth="2" />
              {!reduce && <path d={d} className="wire-pulse" stroke="#FFD60A" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round" />}
            </g>
          ))}
        </svg>
      </div>

      <div className="relative flex items-center gap-3 px-3 py-4 sm:gap-6 sm:px-6 sm:py-5">
        <span className="hidden sm:block"><ChipMark size={92} /></span>
        <span className="sm:hidden"><ChipMark size={58} /></span>
        {/* the text sits on a dark patch so the wires pass behind it, not through it */}
        <div className="relative min-w-0 flex-1">
          <div className="absolute -inset-x-6 -inset-y-3 bg-ink-900/90 blur-md sm:right-auto sm:w-[34rem]" aria-hidden="true" />
          <div className="relative">
            <div className="text-xs font-semibold text-accent">
              PYQ Lens <span className="font-normal text-accent/60">×</span> PrepTrack
            </div>
            <p className="mt-1 max-w-lg text-balance font-display text-[26px] font-black leading-[1.02] text-white sm:text-[40px]">Something smarter is coming to your exam prep.</p>
            <p className="mt-1.5 flex items-center text-sm text-zinc-300">
              Teaser reveal coming soon
              <Dots reduce={reduce} />
            </p>
          </div>
        </div>
      </div>
      {preview && <p className="relative border-t border-white/[0.06] px-5 py-2.5 text-xs text-zinc-400">Owner preview: students see this near the top of their dashboard.</p>}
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
