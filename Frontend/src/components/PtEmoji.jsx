import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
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

// The button next to a text box that opens the PrepTrack emoji panel.
// The panel floats over the page (a portal), so a modal or a scrolling box can't cut it off;
// it opens above the button when there's room, otherwise below.
const PANEL_W = 304;
export function PtEmojiButton({ onPick, className = "" }) {
  const [pos, setPos] = useState(null); // null = closed
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const open = !!pos;

  const toggle = () => {
    if (open) return setPos(null);
    const r = btnRef.current.getBoundingClientRect();
    const w = Math.min(PANEL_W, window.innerWidth - 16);
    const h = 230;
    const left = Math.min(Math.max(r.right - w, 8), window.innerWidth - w - 8);
    const top = r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8;
    setPos({ top, left, w });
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
        className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${open ? "border-accent/50 bg-white/10" : "border-white/10 hover:border-accent/40 hover:bg-white/[0.06]"}`}
        aria-label="PrepTrack emojis"
        aria-expanded={open}
        title="PrepTrack emojis"
      >
        <PtEmojiImg emoji={PT_EMOJIS[0]} size={24} />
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
              className="rounded-2xl border border-white/10 bg-ink-800 p-2 shadow-2xl shadow-black/60"
              role="menu"
              aria-label="PrepTrack emojis"
            >
              <div className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">PrepTrack emojis</div>
              <PtEmojiGrid
                onPick={(code) => {
                  setPos(null);
                  onPick(code);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
