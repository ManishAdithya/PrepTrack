import React from "react";
import { motion } from "framer-motion";

// Progress as a row of LEDs that light up one by one. value: 0 to 1
export default function Meter({ value = 0, cells = 16, className = "" }) {
  const lit = Math.max(0, Math.min(1, value)) * cells;
  return (
    <div className={`flex gap-[3px] ${className}`} aria-hidden="true">
      {Array.from({ length: cells }, (_, i) => (
        <span key={i} className="h-2 flex-1 bg-white/10">
          {i < lit && (
            <motion.span
              className="block h-full bg-accent shadow-[0_0_8px_rgb(var(--accent)/0.6)]"
              style={{ width: `${Math.min(1, lit - i) * 100}%` }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 + i * 0.045, duration: 0.08 }}
            />
          )}
        </span>
      ))}
    </div>
  );
}
