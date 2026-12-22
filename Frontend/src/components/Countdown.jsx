import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

// One reading. When it changes, the old number tips back and the new one swings up, like a split-flap board.
function Digit({ value, label, big }) {
  const v = String(value).padStart(2, "0");
  return (
    <div className={big ? "" : "text-zinc-300"}>
      <div className="relative overflow-hidden [perspective:400px]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={v}
            initial={{ rotateX: -95, y: "45%", opacity: 0 }}
            animate={{ rotateX: 0, y: 0, opacity: 1 }}
            exit={{ rotateX: 95, y: "-45%", opacity: 0 }}
            transition={{ duration: 0.38, ease: [0.2, 0.9, 0.3, 1] }}
            className={`block font-display font-black leading-[0.95] tabular-nums ${big ? "text-[5.2rem] text-accent" : "text-4xl"}`}
          >
            {v}
          </motion.span>
        </AnimatePresence>
      </div>
      <div className="text-xs text-zinc-400">{label}</div>
    </div>
  );
}

// Live ticking countdown to an exam date
export default function Countdown({ date }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const diff = Math.max(0, new Date(date) - now);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);

  return (
    <div className="flex items-end gap-4">
      <Digit big value={days} label={days === 1 ? "day" : "days"} />
      <Digit big value={hours} label="hours" />
      <div className="mb-0.5 space-y-1.5">
        <Digit value={mins} label="min" />
        <Digit value={secs} label="sec" />
      </div>
    </div>
  );
}
