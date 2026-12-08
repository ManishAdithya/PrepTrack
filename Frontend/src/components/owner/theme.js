import { useCallback, useEffect, useRef, useState } from "react";
import API from "../../api";

// ---- chart tokens (validated on #16161a: single series = brand yellow; two series = #c98500 + #3987e5;
// up to four categories = CATEGORICAL in this fixed order, never cycled) ----
export const ACCENT = "#FFD60A";
export const SERIES = { posts: "#c98500", comments: "#3987e5" };
export const CATEGORICAL = ["#c98500", "#3987e5", "#1baf7a", "#a970e0"];
export const STATUS = { good: "#0ca30c", warning: "#fab219", serious: "#ec835a", critical: "#d03b3b", neutral: "#71717a" };
export const STATUS_LOOK = {
  healthy: { label: "Healthy", color: STATUS.good },
  degraded: { label: "Degraded", color: STATUS.warning },
  critical: { label: "Critical", color: STATUS.critical },
  unknown: { label: "Unknown", color: STATUS.neutral },
};
export const AXIS = { fill: "#a1a1aa", fontSize: 11 };
export const GRID = "rgba(255,255,255,0.06)";

export const shortDay = (k) => new Date(k + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const shortDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
export const dateTime = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
// "just now", "3 h ago", "yesterday", "5 days ago"
export const ago = (d) => {
  const mins = Math.round((Date.now() - new Date(d)) / 60000);
  if (mins < 60) return mins <= 1 ? "just now" : `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
};
// a server percentage (one decimal, or null when there is no denominator)
export const fmtPct = (v) => (v === null || v === undefined ? null : `${Number.isInteger(v) ? v : v.toFixed(1)}%`);

export const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "all", label: "All time" },
];
export const PREV_LABEL = { today: "same hours yesterday", "7d": "previous 7 days", "30d": "previous 30 days", all: null };

// Loads one owner analytics endpoint for a range; keeps the last good data while reloading
export function useAnalytics(path, range, extra = "") {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    API.get(`/owner/analytics/${path}?range=${range}${extra}`)
      .then(({ data }) => n === seq.current && setState({ data, error: null, loading: false }))
      .catch((e) =>
        n === seq.current &&
        setState((s) => ({ ...s, loading: false, error: e.response?.status === 404 ? "This page is only for the PrepTrack owner." : e.response?.data?.message || "Couldn't load these analytics." }))
      );
  }, [path, range, extra]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

// ---- CSV export of aggregate numbers (no personal data) ----
const cell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCsv(rows) {
  if (!rows.length) return "";
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}
export function downloadCsv(name, rows) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
