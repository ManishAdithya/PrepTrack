import React, { useId, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CircleHelp, Download, HelpCircle, Minus, RefreshCw } from "lucide-react";
import { item } from "../ui/motion.js";
import { ACCENT, STATUS, STATUS_LOOK, PREV_LABEL, dateTime, downloadCsv } from "./theme.js";

// Building blocks of the owner dashboard (dark cards, yellow accent)

export function Panel({ title, sub, children, className = "", right, tip }) {
  return (
    <motion.section variants={item} className={`rounded-2xl border border-white/[0.08] bg-ink-800 p-4 sm:p-5 ${className}`}>
      <div className="mb-3 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-1.5 font-display text-xl font-extrabold text-white">
            {title}
            {tip && <InfoTip text={tip} />}
          </h2>
          {sub && <p className="text-xs text-zinc-500">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </motion.section>
  );
}

export function Tile({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-ink-800 p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{label}</div>
      <div className="mt-1 font-display text-3xl font-bold text-white">{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-zinc-400">{sub}</div>}
    </div>
  );
}

// small labelled number inside a panel
export function Stat({ label, value, note }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-ink-900 p-3">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="font-display text-2xl font-bold tabular-nums text-white">{value}</dd>
      {note && <dd className="text-[11px] text-zinc-500">{note}</dd>}
    </div>
  );
}

// label · count chips
export function Chips({ items }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs text-zinc-400">
      {items.map(([label, n]) => (
        <span key={label} className="rounded-[3px] border border-white/10 px-2.5 py-1">
          {label} <span className="font-semibold text-white">{n}</span>
        </span>
      ))}
    </div>
  );
}

// One tooltip for every chart: label + values in text ink, colored dot carries identity
export function Tip({ active, payload, label, fmt, unit }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-xs shadow-xl">
      <div className="mb-1 font-semibold text-white">{fmt ? fmt(label) : label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-zinc-300">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold text-white">{p.value ?? "—"}{p.value != null && unit ? unit : ""}</span>
        </div>
      ))}
    </div>
  );
}

// Horizontal proportion bar + legend with counts (identity never by color alone)
export function StatusBar({ parts }) {
  const total = parts.reduce((t, p) => t + p.n, 0);
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(", ")}>
        {total === 0 ? (
          <div className="h-full w-full bg-white/[0.06]" />
        ) : (
          parts.filter((p) => p.n > 0).map((p) => <div key={p.label} title={`${p.label}: ${p.n}`} className="h-full first:rounded-l last:rounded-r" style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />)
        )}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="truncate text-zinc-300">{p.label}</span>
            <span className="ml-auto font-semibold tabular-nums text-white">{p.n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ranked list with a thin bar showing each row's share of the top value
export function RankList({ rows, empty }) {
  if (!rows.length) return <p className="text-sm text-zinc-400">{empty}</p>;
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="space-y-2.5">
      {rows.map((r, i) => (
        <li key={r.key ?? i} className="text-sm">
          <div className="flex items-baseline gap-2">
            <span className="w-4 shrink-0 text-xs tabular-nums text-zinc-500">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-zinc-100">{r.label}</span>
            <span className="shrink-0 tabular-nums font-semibold text-white">{r.valueLabel ?? r.value}</span>
          </div>
          {r.sub && <div className="ml-6 text-[11px] text-zinc-500">{r.sub}</div>}
          <div className="ml-6 mt-1 h-1 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full" style={{ width: `${(r.value / top) * 100}%`, background: ACCENT }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

// A small (?) that explains how a number is defined; works on hover, focus and tap
export function InfoTip({ text }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label="What does this mean?"
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="rounded-full text-zinc-500 hover:text-white focus:text-white focus:outline-none"
      >
        <CircleHelp size={13} />
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute left-1/2 top-5 z-40 w-64 -translate-x-1/2 rounded-lg border border-white/10 bg-ink-900 p-2.5 text-left text-[11px] font-normal normal-case leading-relaxed tracking-normal text-zinc-300 shadow-xl">
          {text}
        </span>
      )}
    </span>
  );
}

// "+12% vs previous 7 days" (up/down arrows plus words, never color alone)
export function Delta({ change, range, invert = false }) {
  const label = PREV_LABEL[range];
  if (!label) return null;
  if (change === null || change === undefined) return <span className="text-[11px] text-zinc-500">no comparison vs {label}</span>;
  const up = change > 0;
  const flat = change === 0;
  const good = flat ? null : invert ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="text-[11px] leading-snug" style={{ color: good === null ? "#a1a1aa" : good ? "#4ade80" : "#f87171" }}>
      <Icon size={12} aria-hidden="true" className="mr-0.5 inline -translate-y-px" />
      {flat ? "no change" : `${up ? "+" : ""}${change}%`} <span className="text-zinc-500">vs {label}</span>
    </span>
  );
}

// "Not enough data" instead of a misleading 0%
export const NotEnough = ({ short }) => <span className="text-sm font-semibold text-zinc-500">{short ? "—" : "Not enough data"}</span>;

// Headline metric with an optional definition, comparison and note
export function Metric({ label, value, note, tip, change, range, invert, empty }) {
  const missing = value === null || value === undefined;
  return (
    <div className="rounded-xl border border-white/[0.06] bg-ink-900 p-3">
      <dt className="flex items-center gap-1 text-xs text-zinc-500">
        {label}
        {tip && <InfoTip text={tip} />}
      </dt>
      <dd className="mt-0.5 font-display text-2xl font-bold tabular-nums text-white">{missing ? <NotEnough /> : value}</dd>
      {missing && empty && <dd className="text-[11px] text-zinc-500">{empty}</dd>}
      {note && <dd className="text-[11px] text-zinc-500">{note}</dd>}
      {change !== undefined && (
        <dd>
          <Delta change={change} range={range} invert={invert} />
        </dd>
      )}
    </div>
  );
}

export function StatusPill({ status, big }) {
  const s = STATUS_LOOK[status] || STATUS_LOOK.unknown;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-[3px] border border-white/10 font-semibold text-white ${big ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-[11px]"}`}>
      <span className={`${big ? "h-2.5 w-2.5" : "h-2 w-2"} rounded-full`} style={{ background: s.color }} aria-hidden="true" />
      {s.label}
    </span>
  );
}

export function LoadError({ error, onRetry }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-ink-800 p-5 text-sm text-zinc-300">
      <AlertTriangle size={17} style={{ color: STATUS.serious }} />
      <span className="flex-1">{error}</span>
      {onRetry && (
        <button onClick={onRetry} className="btn-ghost !min-h-[34px] !px-3 !py-1.5 text-xs">
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyNote({ children }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-ink-900 p-4 text-sm text-zinc-400">
      <HelpCircle size={15} className="mt-0.5 shrink-0 text-zinc-500" />
      <span>{children}</span>
    </p>
  );
}

// "Updated 3:41 pm · Refresh · Export CSV" for a tab
export function TabBar({ generatedAt, loading, onRefresh, csv }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-zinc-500">
      {generatedAt && <span>Updated {dateTime(generatedAt)} IST</span>}
      {onRefresh && (
        <button onClick={onRefresh} className="btn-ghost !min-h-[32px] !px-2.5 !py-1 text-xs" aria-label="Refresh">
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      )}
      {csv && (
        <button onClick={() => downloadCsv(csv.name, csv.rows())} className="btn-ghost !min-h-[32px] !px-2.5 !py-1 text-xs">
          <Download size={13} /> Export CSV
        </button>
      )}
    </div>
  );
}
