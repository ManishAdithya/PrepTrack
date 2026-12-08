import React, { memo, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { partsUntil } from "../../utils/pyqLens.js";

// One unit of the countdown. Memoised, so a tick re-renders only the units that changed.
const Unit = memo(function Unit({ value, label, still }) {
  const v = String(value).padStart(2, "0");
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center">
      <div className="relative grid h-16 w-full max-w-[88px] place-items-center overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-ink-800 to-ink-950 sm:h-20">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={v}
            initial={still ? false : { y: "-60%", opacity: 0, filter: "blur(4px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={still ? undefined : { y: "60%", opacity: 0, filter: "blur(4px)" }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="font-display text-[28px] font-bold tabular-nums tracking-tight text-white sm:text-4xl"
          >
            {v}
          </motion.span>
        </AnimatePresence>
        <div className="pointer-events-none absolute inset-x-2 top-1/2 h-px bg-black/40" />
      </div>
      <div className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">{label}</div>
    </div>
  );
});

// Live countdown to a fixed instant. `skewMs` (server time − device time) keeps a wrong phone clock
// from showing the wrong time; it only affects the display, the server decides the state.
// The timer is aligned to whole seconds, stops at zero and is cleared on unmount.
export default function LaunchCountdown({ target, skewMs = 0, onZero }) {
  const reduce = useReducedMotion();
  const [now, setNow] = useState(() => Date.now() + skewMs);
  const fired = useRef(false);
  const zeroRef = useRef(onZero);
  zeroRef.current = onZero;

  useEffect(() => {
    let timer;
    const tick = () => {
      const t = Date.now() + skewMs;
      setNow(t);
      if (t >= target) {
        if (!fired.current) {
          fired.current = true;
          zeroRef.current?.();
        }
        return; // no more ticks after zero
      }
      timer = setTimeout(tick, 1000 - (t % 1000) + 5);
    };
    tick();
    return () => clearTimeout(timer);
  }, [target, skewMs]);

  const p = partsUntil(target, now);
  const sep = <span className="mt-4 font-display text-xl text-zinc-700 sm:mt-6 sm:text-2xl" aria-hidden="true">:</span>;
  // what a screen reader hears: changes once a minute, never on every tick
  const spoken = p.days || p.hours || p.minutes ? `${p.days} days, ${p.hours} hours and ${p.minutes} minutes left` : p.done ? "Launching now" : "Less than a minute left";
  return (
    <div role="timer" aria-label={spoken}>
      <div className="flex items-start gap-1.5 sm:gap-3" aria-hidden="true">
        <Unit value={p.days} label="Days" still={reduce} />
        {sep}
        <Unit value={p.hours} label="Hours" still={reduce} />
        {sep}
        <Unit value={p.minutes} label="Mins" still={reduce} />
        {sep}
        <Unit value={p.seconds} label="Secs" still={reduce} />
      </div>
    </div>
  );
}
