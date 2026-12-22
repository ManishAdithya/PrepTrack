import React, { memo, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { partsUntil } from "../../utils/pyqLens.js";

// One unit of the countdown: the old number tips back and the new one swings up, like a split-flap board.
// Memoised, so a tick re-renders only the units that changed.
const Unit = memo(function Unit({ value, label, still, lead }) {
  const v = String(value).padStart(2, "0");
  return (
    <div className="min-w-0">
      <div className="relative overflow-hidden [perspective:500px]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={v}
            initial={still ? false : { rotateX: -95, y: "45%", opacity: 0 }}
            animate={{ rotateX: 0, y: 0, opacity: 1 }}
            exit={still ? undefined : { rotateX: 95, y: "-45%", opacity: 0 }}
            transition={{ duration: still ? 0 : 0.38, ease: [0.2, 0.9, 0.3, 1] }}
            className={`block font-display text-[min(16.5cqw,5.5rem)] font-black leading-[0.95] tabular-nums sm:text-[7rem] ${lead ? "text-accent" : "text-white"}`}
          >
            {v}
          </motion.span>
        </AnimatePresence>
      </div>
      <div className="mt-1 text-sm text-zinc-400">{label}</div>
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
  // what a screen reader hears: changes once a minute, never on every tick
  const spoken = p.days || p.hours || p.minutes ? `${p.days} days, ${p.hours} hours and ${p.minutes} minutes left` : p.done ? "Launching now" : "Less than a minute left";
  return (
    <div role="timer" aria-label={spoken}>
      <div className="flex justify-between gap-2 sm:justify-start sm:gap-9" aria-hidden="true">
        <Unit lead value={p.days} label={p.days === 1 ? "day" : "days"} still={reduce} />
        <Unit value={p.hours} label="hours" still={reduce} />
        <Unit value={p.minutes} label="min" still={reduce} />
        <Unit value={p.seconds} label="sec" still={reduce} />
      </div>
    </div>
  );
}
