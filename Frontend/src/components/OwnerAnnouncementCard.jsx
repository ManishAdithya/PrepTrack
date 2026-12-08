import React, { useState } from "react";
import { motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";
import { timeAgo } from "../utils/ui.js";
import { EmojiText } from "./PtEmoji.jsx";

// An announcement from the site owner, pinned at the top of the student dashboard
// until the student taps "Got it". Long messages show two lines with "Read more".
export default function OwnerAnnouncementCard({ note, onDismiss }) {
  const [open, setOpen] = useState(false);
  const long = note.message.length > 140 || note.message.includes("\n");
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginTop: 0, transition: { duration: 0.25 } }}
      className="flex items-start gap-3 rounded-xl border border-accent bg-accent/[0.07] px-3.5 py-3"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-black">
        <ShieldCheck size={17} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="text-sm font-semibold text-white"><EmojiText text={note.title} size={18} big={false} /></span>
          <span className="rounded bg-accent px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-black">Admin</span>
          <span className="text-xs text-zinc-500">· {timeAgo(note.createdAt)}</span>
        </div>
        <p className={`mt-0.5 whitespace-pre-line text-[13px] leading-relaxed text-zinc-400 ${open ? "" : "line-clamp-2"}`}><EmojiText text={note.message} size={18} big={false} /></p>
        {long && (
          <button type="button" onClick={() => setOpen((o) => !o)} className="mt-0.5 text-xs font-semibold text-accent hover:underline">
            {open ? "Show less" : "Read more"}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(note)}
        className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-black transition hover:bg-accent-soft"
      >
        Got it
      </button>
    </motion.div>
  );
}
