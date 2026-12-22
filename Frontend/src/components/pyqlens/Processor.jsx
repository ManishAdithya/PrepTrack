import React, { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ChipMark } from "./PyqLensHint.jsx";

// React wrapper for the 3D Intelligence processor (src/three/processor.js), fetched only when this card is shown.
// Without WebGL the drawn chip from the hint stands in for it.
export default function Processor({ mode, className = "" }) {
  const holder = useRef(null);
  const still = !!useReducedMotion();
  const [state, setState] = useState("loading"); // loading | ready | failed

  useEffect(() => {
    let gone = false;
    let api = null;
    const wide = window.matchMedia("(min-width: 1024px)");
    const view = () => (wide.matches ? { radius: 5.7, shift: [0.27, 0.01] } : { radius: 5.1, shift: [0, 0] });
    const onWide = () => api?.setView(view());
    // a WebGL context can't be reused after it is released, so each mount gets a fresh <canvas>
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full touch-pan-y";
    holder.current.appendChild(canvas);
    Promise.all([import("../../three/processor.js"), document.fonts?.load?.("800 40px Shoulders").catch(() => {})])
      .then(([{ createProcessor }]) => {
        if (gone) return;
        api = createProcessor(canvas, { still, mode, view: view() });
        wide.addEventListener("change", onWide);
        setState("ready");
      })
      .catch(() => !gone && setState("failed"));
    return () => {
      gone = true;
      wide.removeEventListener("change", onWide);
      api?.dispose();
      canvas.remove();
    };
  }, [still, mode]);

  return (
    <div className={className} aria-hidden="true">
      <div
        ref={holder}
        className={`absolute inset-0 transition-opacity duration-700 ${state === "ready" ? "opacity-100" : "opacity-0"}`}
        style={{ maskImage: "linear-gradient(180deg, #000 78%, transparent)", WebkitMaskImage: "linear-gradient(180deg, #000 78%, transparent)" }}
      />
      {state === "failed" && (
        <div className="absolute inset-0 grid place-items-center lg:left-1/2">
          <ChipMark size={170} />
        </div>
      )}
    </div>
  );
}
