import React from "react";

// The board behind every page: printed traces on deep green, with a pulse of current now and then.
// Drawn once as an SVG; only three short dashes ever move.
const TRACES = [
  "M-20 140H260L330 210V430L400 500H760L820 440H1100L1160 380H1620",
  "M1620 90H1290L1220 160V300L1150 370H900L830 300V120L770 60H-20",
  "M-20 720H180L250 650H520L590 720V920",
  "M1620 640H1380L1310 710H1050L980 780V920",
  "M620 -20V180L690 250H940L1010 320V560L1080 630H1620",
  "M-20 330H120L190 400V620L260 690H460L530 760V920",
  "M1430 -20V210L1360 280V520L1430 590V920",
];
const VIAS = [[330, 320], [590, 800], [1220, 230], [830, 210], [980, 850], [1010, 440], [190, 510], [1360, 400], [620, 90], [1430, 760], [460, 690], [1100, 440]];

export default function AuroraBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink-950">
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 90% 70% at 70% 0%, #0a4436 0%, transparent 70%)" }} />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" fill="none">
        <g stroke="#2F8F70" strokeOpacity="0.2" strokeWidth="2">
          {TRACES.map((d) => <path key={d} d={d} />)}
          {TRACES.slice(0, 5).map((d) => <path key={d} d={d} transform="translate(12 12)" />)}
        </g>
        <g stroke="#FFB270" strokeWidth="2.5" strokeLinecap="round" className="hidden md:block">
          {TRACES.slice(0, 3).map((d, i) => <path key={d} d={d} className="trace-pulse" style={{ animationDelay: `${i * 3.1}s` }} />)}
        </g>
        <g fill="#031713" stroke="#2F8F70" strokeOpacity="0.45" strokeWidth="3">
          {VIAS.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="6" />)}
        </g>
      </svg>
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, transparent 20%, rgba(3,23,19,0.75) 100%)" }} />
    </div>
  );
}
