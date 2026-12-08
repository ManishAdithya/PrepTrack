import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import Avatar from "./ui/Avatar.jsx";
import { AdminAvatar } from "./ui/AdminBadge.jsx";

// WhatsApp-style "is typing…" under a forum thread's replies: the typers' faces (stacked when there
// are several), a bubble with three bouncing dots, and who it is.

const label = (people) => {
  const names = people.map((p) => p.name);
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} are typing`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others are typing`;
};

function Dots() {
  return (
    <span className="flex items-center gap-[5px]" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="block h-[7px] w-[7px] rounded-full bg-zinc-300"
          animate={{ y: [0, -5, 0], opacity: [0.45, 1, 0.45] }}
          transition={{ duration: 1, repeat: Infinity, ease: "easeInOut", delay: i * 0.16 }}
        />
      ))}
    </span>
  );
}

export default function TypingIndicator({ people = [] }) {
  const shown = people.slice(0, 3);
  return (
    <AnimatePresence>
      {people.length > 0 && (
        <motion.div
          key="typing"
          layout
          initial={{ opacity: 0, y: 14, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.92, transition: { duration: 0.18 } }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
          className="flex items-end gap-3"
          role="status"
          aria-live="polite"
        >
          {/* faces: one, or a stack that grows as more people start typing */}
          <div className="flex shrink-0 items-end">
            <AnimatePresence initial={false}>
              {shown.map((p, i) => (
                <motion.div
                  key={p.name}
                  layout
                  initial={{ opacity: 0, scale: 0.3, x: -10 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.3 }}
                  transition={{ type: "spring", stiffness: 500, damping: 24 }}
                  className={`rounded-full ring-2 ring-ink-900 ${i > 0 ? "-ml-3" : ""}`}
                  style={{ zIndex: shown.length - i }}
                >
                  {p.byOwner ? <AdminAvatar size={30} /> : <Avatar name={p.name} size={30} />}
                </motion.div>
              ))}
            </AnimatePresence>
            {people.length > 3 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="-ml-3 grid h-[30px] w-[30px] place-items-center rounded-full bg-ink-600 text-[10px] font-bold text-zinc-200 ring-2 ring-ink-900"
              >
                +{people.length - 3}
              </motion.span>
            )}
          </div>

          <div className="flex flex-col items-start">
            <motion.div layout className="rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.06] px-4 py-3">
              <Dots />
            </motion.div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={label(people)}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="mt-1 text-[11px] italic text-zinc-400"
              >
                {label(people)}…
              </motion.span>
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
