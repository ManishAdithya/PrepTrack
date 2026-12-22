import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Brand } from "./NavSidebar.jsx";
import CircuitCity from "./CircuitCity.jsx";

// What the class shares, as towers on the board
export const SHOWCASE = [
  { id: "notes", code: "NOTES", label: "Notes", floors: 7 },
  { id: "pyq", code: "PYQ", label: "Previous papers", floors: 8, hot: true },
  { id: "slides", code: "PPT", label: "Slides", floors: 5 },
  { id: "forum", code: "ASK", label: "Class forum", floors: 4 },
  { id: "exams", code: "EXAM", label: "Exam countdown", floors: 3 },
  { id: "ranks", code: "XP", label: "Ranks", floors: 2 },
];

const lines = ["Your class,", "wired in."];

// Frame for the login and signup pages: the live 3D board behind, the form on the left.
// On phones the board sits on top and the form follows.
export default function AuthShell({ children }) {
  const wide = typeof window !== "undefined" && window.innerWidth >= 1024;
  const view = useMemo(() => (wide ? { radius: 9.6, shift: [0.23, 0.04] } : { radius: 9.2, shift: [0, 0.04], elevation: 36 }), [wide]);
  return (
    <div className="relative min-h-screen overflow-x-clip bg-ink-950 text-zinc-100">
      <div className="absolute inset-x-0 top-0 h-[400px] lg:fixed lg:inset-0 lg:h-auto" aria-hidden="true">
        <CircuitCity nodes={SHOWCASE} view={view} labels={false} fade={false} className="h-full" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink-950/70 via-transparent to-ink-950 lg:hidden" />
        <div className="absolute inset-0 hidden lg:block" style={{ background: "linear-gradient(90deg, #031713 0%, rgba(3,23,19,0.94) 30%, rgba(3,23,19,0) 58%)" }} />
      </div>

      <header className="relative z-10 flex items-center justify-between gap-3 px-4 pt-5 sm:px-8 lg:px-12 lg:pt-8">
        <Brand subtitle="EEE · Amrita" />
        <Link to="/about" className="group inline-flex items-center gap-1.5 rounded-lg bg-ink-950/60 px-3 py-2 text-sm font-semibold text-white backdrop-blur-sm transition hover:text-accent">
          <span className="sm:hidden">What is this?</span>
          <span className="hidden sm:inline">What does PrepTrack do?</span>
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </Link>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-md px-4 pb-10 pt-52 lg:mx-0 lg:max-w-none lg:px-12 lg:pt-10">
        <p className="mb-8 font-display text-[4rem] font-black uppercase leading-[0.92] lg:leading-[0.86] text-white sm:text-7xl lg:text-[clamp(4.5rem,7.2vw,8.5rem)]">
          {lines.map((l, i) => (
            <span key={l} className="-mb-[0.14em] block overflow-hidden pb-[0.16em] pt-[0.06em]">
              <motion.span className="block whitespace-nowrap" initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 0.8, delay: 0.15 + i * 0.12, ease: [0.16, 1, 0.3, 1] }}>
                {l}
              </motion.span>
            </span>
          ))}
        </p>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="glass-strong w-full p-5 sm:p-7 lg:max-w-[430px]"
        >
          {children}
        </motion.div>
        <div className="mt-5 text-xs text-zinc-500">By students, for students</div>
      </main>
    </div>
  );
}
