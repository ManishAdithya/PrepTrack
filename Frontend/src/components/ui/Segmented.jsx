import React, { useId } from "react";
import { motion } from "framer-motion";
import ScrollRow from "./ScrollRow.jsx";

// Pill tabs with a sliding highlight. On narrow screens the row scrolls sideways, with an arrow on any side that hides more.
export default function Segmented({ options, value, onChange, className = "", size = "md" }) {
  const id = useId();
  const pad = size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm";

  return (
    <ScrollRow active={value} className={`inline-block rounded-xl border border-white/10 bg-ink-900 align-top ${className}`} innerClassName="p-1">
      {options.map((o) => {
        const opt = typeof o === "string" ? { value: o, label: o } : o;
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`relative flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-semibold transition-colors ${pad} ${
              active ? "text-black" : "text-zinc-400 hover:text-white"
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-lg bg-accent"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {opt.icon && <opt.icon size={14} />}
              {opt.label}
              {opt.count != null && (
                <span className={`rounded-full px-1.5 text-[10px] ${active ? "bg-black/15" : "bg-white/10"}`}>{opt.count}</span>
              )}
            </span>
          </button>
        );
      })}
    </ScrollRow>
  );
}
