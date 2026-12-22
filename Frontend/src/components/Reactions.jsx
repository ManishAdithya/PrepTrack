import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, SmilePlus } from "lucide-react";
import { EMOJI_GROUPS, REACTIONS } from "../utils/reactions.js";
import { Glyph, PtEmojiGrid } from "./PtEmoji.jsx";

// WhatsApp-style reactions on a forum message. Long-press the message (or tap the smiley next to it)
// to pick one; one reaction per person, tap the same one again to remove it. The pill under the
// message shows the reactions, and tapping it lists who reacted.
// The picker and the list float above the page (a portal), so a scrolling reply list can't cut them off.

const GAP = 6;
const EDGE = 8;

// Where a floating box of size w×h goes next to `anchor`: above it if there's room, otherwise below;
// lined up with the anchor's right edge (or left edge when `fromLeft`), kept inside the screen
function place(anchor, w, h, fromLeft) {
  const r = anchor.getBoundingClientRect();
  const top = r.top - h - GAP >= EDGE ? r.top - h - GAP : r.bottom + GAP;
  const left = Math.min(Math.max(fromLeft ? r.left : r.right - w, EDGE), window.innerWidth - w - EDGE);
  return { top, left };
}

// A box floating over the page next to `anchorRef`; closes on outside tap, Escape, scroll or resize
function Floating({ open, onClose, anchorRef, fromLeft, preferBelow = false, layoutKey, className = "", children, label }) {
  const boxRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return setPos(null);
    const box = boxRef.current;
    const w = box?.offsetWidth || 240;
    const h = box?.offsetHeight || 48;
    if (preferBelow) {
      const r = anchorRef.current.getBoundingClientRect();
      const below = r.bottom + GAP + h <= window.innerHeight - EDGE;
      const left = Math.min(Math.max(fromLeft ? r.left : r.right - w, EDGE), window.innerWidth - w - EDGE);
      setPos({ top: below ? r.bottom + GAP : r.top - h - GAP, left });
    } else setPos(place(anchorRef.current, w, h, fromLeft));
  }, [open, anchorRef, fromLeft, preferBelow, layoutKey]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (boxRef.current?.contains(e.target) || anchorRef.current?.contains(e.target)) return;
      onClose();
    };
    const onKey = (e) => e.key === "Escape" && onClose();
    // the page moved (but not scrolling inside the box itself, like the emoji panel)
    const onMove = (e) => {
      if (e?.target instanceof Node && boxRef.current?.contains(e.target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, onClose, anchorRef]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={boxRef}
          role="menu"
          aria-label={label}
          initial={{ opacity: 0, scale: 0.7, y: 6 }}
          animate={{ opacity: pos ? 1 : 0, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.75, y: 4, transition: { duration: 0.12 } }}
          transition={{ type: "spring", stiffness: 500, damping: 26 }}
          style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, zIndex: 80 }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

// Wraps one message bubble. `align` is "left" or "right" (your own messages sit on the right).
export default function Reactable({ reactions = [], userId, onReact, align = "left", alwaysShow = false, children }) {
  const [picking, setPicking] = useState(false);
  const [more, setMore] = useState(false); // the full emoji panel behind "+"
  const [listing, setListing] = useState(false);
  const buttonRef = useRef(null);
  const pillRef = useRef(null);
  const press = useRef(null);

  const mine = reactions.find((r) => String(r.userId) === String(userId))?.emoji;
  const counts = [...reactions.reduce((m, r) => m.set(r.emoji, (m.get(r.emoji) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const top = counts.slice(0, 3);
  // the quick row: the six standard ones, plus yours if you picked something else from the panel
  const quick = mine && !REACTIONS.includes(mine) ? [...REACTIONS, mine] : REACTIONS;
  const right = align === "right";

  const pick = (emoji) => {
    setPicking(false);
    setMore(false);
    onReact(emoji);
  };
  const closePicker = () => {
    setPicking(false);
    setMore(false);
  };

  // long-press (touch) opens the picker, like WhatsApp
  const startPress = (e) => {
    if (e.pointerType === "mouse") return;
    press.current = setTimeout(() => {
      setPicking(true);
      navigator.vibrate?.(10);
    }, 450);
  };
  const endPress = () => clearTimeout(press.current);

  return (
    <div className={`group/react relative flex flex-col ${right ? "items-end" : "items-start"}`}>
      <div className={`flex items-center gap-1.5 ${right ? "flex-row-reverse" : ""}`}>
        {children && (
          <div onPointerDown={startPress} onPointerUp={endPress} onPointerLeave={endPress} onPointerCancel={endPress} className="min-w-0">
            {children}
          </div>
        )}
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (picking ? closePicker() : setPicking(true))}
          className={`flex h-7 shrink-0 items-center justify-center gap-1 rounded-full text-zinc-500 transition hover:bg-white/10 hover:text-white ${
            alwaysShow ? "px-2 text-xs font-semibold" : "w-7 md:opacity-0 md:focus:opacity-100 md:group-hover/react:opacity-100 [@media(hover:none)]:opacity-60"
          } ${picking ? "!opacity-100 bg-white/10 text-white" : ""}`}
          aria-label="React to this message"
          aria-expanded={picking}
        >
          <SmilePlus size={16} />
          {alwaysShow && "React"}
        </button>
      </div>

      {/* the emoji picker: over the bubble, opening toward it */}
      <Floating
        open={picking}
        onClose={closePicker}
        anchorRef={buttonRef}
        fromLeft={right || alwaysShow}
        layoutKey={more}
        label="Reactions"
        className={
          more
            ? "w-[19.5rem] max-w-[calc(100vw-16px)] rounded-2xl border border-white/10 bg-ink-800 shadow-2xl shadow-black/60"
            : "flex gap-0.5 rounded-full border border-white/10 bg-ink-700 p-1 shadow-2xl shadow-black/60"
        }
      >
        {more ? (
          <div className="fade-edges fade-bottom max-h-72 overflow-y-auto p-2">
            <div className="sticky top-0 z-10 bg-ink-800 px-1 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">Exclusive emojis</div>
            <PtEmojiGrid onPick={pick} selected={mine} cols="grid-cols-6" size={30} />
            {EMOJI_GROUPS.map((g) => (
              <div key={g.name}>
                <div className="sticky top-0 z-10 bg-ink-800 px-1 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{g.name}</div>
                <div className="grid grid-cols-8 gap-0.5">
                  {g.emojis.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => pick(e)}
                      className={`flex h-9 items-center justify-center rounded-lg text-[22px] leading-none transition hover:scale-125 hover:bg-white/10 ${mine === e ? "bg-white/15" : ""}`}
                      aria-label={`React ${e}`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
        {quick.map((e, i) => (
          <motion.button
            key={e}
            type="button"
            onClick={() => pick(e)}
            initial={{ scale: 0, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 18, delay: i * 0.03 }}
            whileHover={{ scale: 1.35, y: -4 }}
            whileTap={{ scale: 0.9 }}
            className={`flex h-9 w-9 items-center justify-center rounded-full text-[22px] leading-none ${mine === e ? "bg-white/15" : ""}`}
            role="menuitem"
            aria-label={`React ${e}`}
          >
            <Glyph emoji={e} size={26} />
          </motion.button>
        ))}
            <motion.button
              type="button"
              onClick={() => setMore(true)}
              initial={{ scale: 0, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 600, damping: 18, delay: quick.length * 0.03 }}
              whileHover={{ scale: 1.15 }}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-zinc-300 hover:text-white"
              aria-label="More emojis"
            >
              <Plus size={18} />
            </motion.button>
          </>
        )}
      </Floating>

      {/* the reactions pill, tucked under the bubble */}
      <AnimatePresence>
        {counts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ type: "spring", stiffness: 500, damping: 24 }}
            className={`relative z-10 ${alwaysShow ? "mt-1" : `-mt-2 ${right ? "mr-3" : "ml-3"}`}`}
          >
            <button
              ref={pillRef}
              type="button"
              onClick={() => setListing((l) => !l)}
              className={`flex items-center gap-0.5 rounded-[3px] border px-1.5 py-0.5 text-[13px] leading-none shadow-md shadow-black/40 transition ${
                mine ? "border-accent/50 bg-ink-600" : "border-white/10 bg-ink-700 hover:border-white/25"
              }`}
              aria-label={`${reactions.length} reaction${reactions.length === 1 ? "" : "s"}. Show who reacted`}
            >
              {top.map(([e]) => (
                <motion.span key={e} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 15 }}>
                  <Glyph emoji={e} size={16} />
                </motion.span>
              ))}
              {reactions.length > 1 && <span className="ml-0.5 text-[11px] font-semibold text-zinc-300">{reactions.length}</span>}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* who reacted */}
      <Floating
        open={listing && counts.length > 0}
        onClose={() => setListing(false)}
        anchorRef={pillRef}
        fromLeft={!right}
        preferBelow
        label="Who reacted"
        className="w-56 rounded-xl border border-white/10 bg-ink-800 p-1.5 text-left shadow-2xl shadow-black/60"
      >
        <div className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{counts.map(([e, n]) => (
            <span key={e} className="mr-2.5 inline-flex items-center gap-1"><Glyph emoji={e} size={14} /> {n}</span>
          ))}</div>
        <ul className="fade-edges fade-bottom max-h-48 overflow-y-auto">
          {[...reactions]
            .sort((a, b) => (String(b.userId) === String(userId)) - (String(a.userId) === String(userId)))
            .map((r) => {
              const isMe = String(r.userId) === String(userId);
              return (
                <li key={String(r.userId)}>
                  <button
                    type="button"
                    disabled={!isMe}
                    onClick={() => {
                      setListing(false);
                      onReact(r.emoji);
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${isMe ? "hover:bg-white/[0.06]" : "cursor-default"}`}
                  >
                    <span className="min-w-0 flex-1 truncate text-zinc-200">
                      {isMe ? "You" : r.name || "Student"}
                      {isMe && <span className="block text-[11px] text-zinc-500">Tap to remove</span>}
                    </span>
                    <span className="text-lg leading-none"><Glyph emoji={r.emoji} size={22} /></span>
                  </button>
                </li>
              );
            })}
        </ul>
      </Floating>
    </div>
  );
}
