import React, { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

// React wrapper for the live 3D board (src/three/board.js). three.js is its own chunk, fetched after the page has painted,
// and every page works without it: no WebGL simply means no board.
//
// nodes: [{ id, code, label, sub, floors, hot }]   onSelect(id): called once the camera has flown to a tower
export default function CircuitCity({ nodes, view, onSelect, centre = true, labels = true, className = "", fade = true, onUnavailable }) {
  // a WebGL context can't be reused after it is released, so each mount gets a fresh <canvas>
  const holder = useRef(null);
  const tags = useRef({});
  const api = useRef(null);
  const still = !!useReducedMotion();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [life, setLife] = useState(0); // goes up when the phone took the picture away and the board has to be rebuilt
  const live = useRef({});
  live.current = { nodes, view, onSelect, onUnavailable };
  const interactive = !!onSelect;

  useEffect(() => {
    let gone = false;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full touch-pan-y";
    canvas.setAttribute("aria-hidden", "true");
    holder.current.appendChild(canvas);
    // phones may drop a page's 3D picture while it is in the background: start a fresh board once it is looked at again
    const redraw = () => {
      if (gone || document.hidden) return;
      document.removeEventListener("visibilitychange", redraw);
      setLife((n) => n + 1);
    };
    const onLost = () => {
      if (gone) return;
      setReady(false);
      document.addEventListener("visibilitychange", redraw);
      setTimeout(redraw, 400);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    Promise.all([import("../three/board.js"), document.fonts?.load?.("800 40px Shoulders").catch(() => {})])
      .then(([{ createBoard }]) => {
        if (gone) return;
        api.current = createBoard(canvas, {
          still,
          centre,
          view: live.current.view,
          onSelect: interactive ? (id) => live.current.onSelect?.(id) : undefined,
          onHover: (id) => Object.entries(tags.current).forEach(([k, el]) => el && (el.dataset.on = k === id ? "1" : "")),
          onFrame: (list) => {
            const width = canvas.clientWidth;
            const placed = [];
            // front towers first: a label that would land on one already placed is left out (its tower still works)
            for (const p of list.sort((a, b) => b.y - a.y)) {
              const el = tags.current[p.id];
              if (!el) continue;
              if (el._w !== width) Object.assign(el, { _w: width, _half: el.offsetWidth / 2 + 4, _tall: el.offsetHeight });
              // labels stay inside the screen even when their tower is at the edge
              const half = el._half;
              if (width > half * 2) p.x = Math.min(width - half, Math.max(half, p.x));
              // a little slack once shown, so a drifting camera doesn't make labels blink
              const slack = el.dataset.out === "1" ? 0 : 6;
              const out = placed.some((q) => Math.abs(q.x - p.x) < q.half + half - 8 - slack && p.y > q.y - q.tall + slack && q.y > p.y - el._tall + slack);
              el.dataset.out = out ? "1" : "";
              el.style.visibility = out ? "hidden" : "";
              if (!out) placed.push({ x: p.x, y: p.y, half, tall: el._tall });
              el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
              el.style.opacity = p.show;
            }
          },
        });
        api.current.build(live.current.nodes);
        setReady(true);
      })
      .catch(() => {
        if (gone) return;
        setFailed(true);
        live.current.onUnavailable?.();
      });
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", redraw);
      api.current?.dispose();
      api.current = null;
      canvas.remove();
    };
  }, [still, centre, interactive, life]);

  // rebuild only when the towers really change
  const key = JSON.stringify(nodes.map((n) => [n.id, n.floors, n.code, n.hot, n.x, n.z]));
  const built = useRef(null);
  useEffect(() => {
    if (built.current !== null && built.current !== key) api.current?.build(live.current.nodes);
    built.current = key;
  }, [key]);
  const viewKey = JSON.stringify(view);
  useEffect(() => api.current?.setView(live.current.view), [viewKey]);

  if (failed) return null; // no 3D on this device: leave no gap

  // the board dissolves into the page on every side
  const mask = "linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent), linear-gradient(180deg, transparent, #000 16%, #000 72%, transparent)";
  return (
    <div className={`relative ${className}`}>
      <div
        ref={holder}
        className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
        style={fade ? { maskImage: mask, WebkitMaskImage: mask, maskComposite: "intersect", WebkitMaskComposite: "source-in" } : undefined}
      />
      {labels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {nodes.map((n) => {
            const Tag = interactive ? "button" : "div";
            return (
              <Tag
                key={n.id}
                ref={(el) => (tags.current[n.id] = el)}
                {...(interactive
                  ? { type: "button", onClick: () => api.current?.select(n.id), onMouseEnter: () => api.current?.hover(n.id), onMouseLeave: () => api.current?.hover(null), onFocus: () => api.current?.hover(n.id), onBlur: () => api.current?.hover(null) }
                  : {})}
                style={{ opacity: 0 }}
                className={`absolute left-0 top-0 max-w-[118px] rounded-[3px] px-1.5 py-0.5 text-center leading-tight transition-colors data-[on='1']:bg-accent data-[on='1']:text-[#1d0d00] sm:max-w-[150px] ${
                  interactive ? "pointer-events-auto" : ""
                } ${n.hot ? "text-accent" : "text-white"}`}
              >
                <span className="line-clamp-2 text-xs font-semibold [text-shadow:0_1px_6px_#031713] sm:text-sm">{n.label}</span>
                {n.sub && <span className={`${nodes.length > 6 ? "hidden sm:block" : "block"} text-[11px] opacity-80 sm:text-xs`}>{n.sub}</span>}
              </Tag>
            );
          })}
        </div>
      )}
    </div>
  );
}

// A short marking for the lid of a chip: "Power Systems" -> "PS", "Signals" -> "SIG"
export const chipCode = (name = "") => {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((w) => w && !/^(and|of|the|for|to|in|lab)$/i.test(w));
  return (words.length > 1 ? words.map((w) => (/^(i{1,3}|iv|v)$/i.test(w) ? "" : w[0])).join("").slice(0, 4) : (words[0] || "?").slice(0, 3)).toUpperCase();
};

// More uploads, taller tower (levels off so one busy subject doesn't leave the screen)
export const floorsFor = (uploads) => Math.min(8, 1 + Math.round(Math.sqrt(Math.max(0, uploads)) * 1.9));
