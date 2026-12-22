import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { SmilePlus } from "lucide-react";
import { EMOJI_GROUPS } from "../utils/reactions.js";
import { PT_EMOJIS, ptEmoji, splitPtEmojis, onlyPtEmojis } from "../utils/ptEmojis.js";

// One PrepTrack emoji as a picture. Copying the text keeps its shortcode (alt).
export function PtEmojiImg({ emoji, size = 22, className = "" }) {
  return (
    <img
      src={emoji.src}
      alt={emoji.code}
      title={emoji.name}
      width={size}
      height={size}
      draggable={false}
      className={`inline-block select-none align-[-0.25em] ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

// Forum text with ":pt-…:" shortcodes drawn as emojis. A message of only 1–3 of them shows as big stickers.
export function EmojiText({ text, size = 22, big = true }) {
  if (!text) return null;
  if (big && onlyPtEmojis(text)) {
    return (
      <span className="flex flex-wrap gap-1 py-1">
        {splitPtEmojis(text)
          .filter((p) => typeof p !== "string")
          .map((e, i) => (
            <motion.span key={i} initial={{ scale: 0.4, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 14, delay: i * 0.05 }}>
              <PtEmojiImg emoji={e} size={72} />
            </motion.span>
          ))}
      </span>
    );
  }
  return splitPtEmojis(text).map((p, i) => (typeof p === "string" ? <React.Fragment key={i}>{p}</React.Fragment> : <PtEmojiImg key={i} emoji={p} size={size} className="mx-px" />));
}

// A reaction: one of ours (":pt-…:") or a standard emoji
export function Glyph({ emoji, size = 20 }) {
  const pt = ptEmoji(emoji);
  return pt ? <PtEmojiImg emoji={pt} size={size} /> : <>{emoji}</>;
}

// The grid of PrepTrack emojis (used by the composer button and the reactions panel)
export function PtEmojiGrid({ onPick, selected, cols = "grid-cols-6", size = 34 }) {
  return (
    <div className={`grid ${cols} gap-1`}>
      {PT_EMOJIS.map((e) => (
        <button
          key={e.id}
          type="button"
          onClick={() => onPick(e.code)}
          className={`flex aspect-square items-center justify-center rounded-xl transition hover:-translate-y-0.5 hover:scale-110 hover:bg-white/10 ${selected === e.code ? "bg-white/15" : ""}`}
          aria-label={e.name}
          title={e.name}
        >
          <PtEmojiImg emoji={e} size={size} />
        </button>
      ))}
    </div>
  );
}

// The small smiley next to a text box. It opens one panel with the exclusive PrepTrack emojis
// first and then the regular ones (the same set as the forum's reaction panel). The panel stays
// open so several can be added; it floats over the page (a portal), so a modal or a scrolling box
// can't cut it off, and opens above the button when there's room, otherwise below.
const PANEL_W = 312;
const PANEL_H = 340;
export function PtEmojiButton({ onPick, className = "" }) {
  const [pos, setPos] = useState(null); // null = closed
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const open = !!pos;

  const toggle = () => {
    if (open) return setPos(null);
    const r = btnRef.current.getBoundingClientRect();
    const w = Math.min(PANEL_W, window.innerWidth - 16);
    // a button on the left opens the panel to its right, one on the right opens it to its left
    const fromLeft = r.left + r.width / 2 < window.innerWidth / 2;
    const left = Math.min(Math.max(fromLeft ? r.left : r.right - w, 8), window.innerWidth - w - 8);
    const top = r.top - PANEL_H - 8 >= 8 ? r.top - PANEL_H - 8 : Math.min(r.bottom + 8, window.innerHeight - PANEL_H - 8);
    setPos({ top: Math.max(top, 8), left, w });
  };

  useEffect(() => {
    if (!open) return;
    const close = () => setPos(null);
    const onDown = (e) => !panelRef.current?.contains(e.target) && !btnRef.current?.contains(e.target) && close();
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <div className={className}>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${open ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/10 hover:text-white"}`}
        aria-label="Add an emoji"
        aria-expanded={open}
        title="Emojis"
      >
        <SmilePlus size={18} />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={panelRef}
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.95, transition: { duration: 0.1 } }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              style={{ position: "fixed", top: pos.top, left: pos.left, width: pos.w, zIndex: 200 }}
              className="rounded-2xl border border-white/10 bg-ink-800 shadow-2xl shadow-black/60"
              role="menu"
              aria-label="Emojis"
            >
              <div className="fade-edges fade-bottom overflow-y-auto p-2" style={{ maxHeight: PANEL_H }}>
                <div className="sticky top-0 z-10 bg-ink-800 px-1 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">Exclusive emojis</div>
                <PtEmojiGrid onPick={onPick} size={30} />
                {EMOJI_GROUPS.map((g) => (
                  <div key={g.name}>
                    <div className="sticky top-0 z-10 bg-ink-800 px-1 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{g.name}</div>
                    <div className="grid grid-cols-8 gap-0.5">
                      {g.emojis.map((e) => (
                        <button
                          key={e}
                          type="button"
                          onClick={() => onPick(e)}
                          className="flex h-9 items-center justify-center rounded-lg text-[22px] leading-none transition hover:scale-125 hover:bg-white/10"
                          aria-label={e}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
