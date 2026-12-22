import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";

const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Which sides of a sideways-scrolling box still hide something
function useOverflow() {
  const ref = useRef(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 4;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [measure]);

  const page = (dir) =>
    ref.current?.scrollBy({ left: dir * Math.max(120, ref.current.clientWidth * 0.7), behavior: still() ? "auto" : "smooth" });

  return { ref, more, measure, page };
}

const fade = (more, size) => ({ "--fade-l": more.left ? size : "0px", "--fade-r": more.right ? size : "0px" });

// A row of buttons that scrolls sideways. A side that hides more fades out and gets an arrow.
// `active` is the current choice: the pressed button is brought into view whenever it changes.
export default function ScrollRow({ children, active, className = "", innerClassName = "" }) {
  const { ref, more, measure, page } = useOverflow();
  const first = useRef(true);

  useEffect(() => {
    const el = ref.current;
    const on = el?.querySelector('[aria-pressed="true"]');
    if (on) {
      const a = on.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      el.scrollBy({ left: a.left - b.left - (b.width - a.width) / 2, behavior: first.current || still() ? "auto" : "smooth" });
    }
    first.current = false;
  }, [active, ref]);

  // The arrows are for mouse and touch: tabbing through the buttons already scrolls the row
  const arrow = (dir, Icon) => (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={() => page(dir)}
      className={`group absolute inset-y-0 z-10 flex w-10 items-center ${dir < 0 ? "left-0 justify-start" : "right-0 justify-end"}`}
    >
      <span className="grid h-7 w-7 place-items-center rounded-full border border-accent/60 bg-ink-700 text-accent shadow-lg transition group-hover:bg-accent group-hover:text-black">
        <Icon size={16} strokeWidth={2.5} />
      </span>
    </button>
  );

  return (
    <div className={`relative min-w-0 max-w-full ${className}`}>
      <motion.div
        ref={ref}
        layoutScroll
        onScroll={measure}
        style={fade(more, "56px")}
        className="fade-edges overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className={`flex w-max min-w-full ${innerClassName}`}>{children}</div>
      </motion.div>
      {more.left && arrow(-1, ChevronLeft)}
      {more.right && arrow(1, ChevronRight)}
    </div>
  );
}

// Same idea for wide tables. The arrows sit above the table so they never cover a value.
export function ScrollTable({ children, className = "", barClassName = "" }) {
  const { ref, more, measure, page } = useOverflow();
  const btn = "grid h-8 w-8 place-items-center rounded-lg border border-accent/50 text-accent transition hover:bg-accent hover:text-black disabled:pointer-events-none disabled:border-white/10 disabled:text-zinc-600";

  return (
    <div className="min-w-0">
      {(more.left || more.right) && (
        <div className={`mb-2 flex items-center justify-end gap-2 text-xs text-zinc-400 ${barClassName}`}>
          <span>{more.right ? "More columns this way" : "Last column"}</span>
          <button type="button" aria-label="Scroll table left" disabled={!more.left} onClick={() => page(-1)} className={btn}>
            <ChevronLeft size={16} />
          </button>
          <button type="button" aria-label="Scroll table right" disabled={!more.right} onClick={() => page(1)} className={btn}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      <div ref={ref} onScroll={measure} style={fade(more, "40px")} className={`fade-edges overflow-x-auto ${className}`}>
        {children}
      </div>
    </div>
  );
}
