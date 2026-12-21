// Recent application errors for the owner's Technical health view. Messages are sanitised before
// they are stored: no stack traces, tokens, passwords, connection strings, push endpoints, emails,
// roll numbers or environment values. Repeats of the same error are counted on one row per day.
import crypto from "crypto";
import mongoose from "mongoose";
import AppError from "../../models/AppError.js";
import { background } from "../background.js";

const SECRET_ENV = ["JWT_SECRET", "MONGO_URI", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "CRON_SECRET", "BLOB_READ_WRITE_TOKEN", "FIREBASE_PRIVATE_KEY"];
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function sanitize(input, max = 240) {
  let s = input instanceof Error ? `${input.name}: ${input.message}` : typeof input === "string" ? input : (() => {
    try {
      return JSON.stringify(input);
    } catch {
      return String(input);
    }
  })();
  s = String(s ?? "").split(/\r?\n\s*at\s|\r?\n/)[0]; // first line only: never a stack trace
  for (const name of SECRET_ENV) {
    const v = process.env[name];
    if (v && v.length >= 8) s = s.replace(new RegExp(escapeRe(v), "g"), `[${name.toLowerCase()}]`);
  }
  s = s
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, "[db-uri]")
    .replace(/bearer\s+[\w.~+/=-]+/gi, "Bearer [redacted]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[jwt]")
    .replace(/(password|passwd|pwd|token|secret|auth|p256dh|key)(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, "$1$2[redacted]")
    .replace(/https?:\/\/([^/\s"']+)[^\s"']*/gi, "[url:$1]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/\b[A-Z]{2}\.[A-Z]{2}\.[A-Z0-9]{2,}\d{5}\b/gi, "[roll]")
    .replace(/\b[a-f0-9]{24}\b/gi, "[id]")
    .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, "[ip]")
    .replace(/[A-Za-z0-9_-]{32,}/g, "[secret]")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export const COMPONENTS = ["api", "db", "auth", "push", "sw", "frontend", "cron"];
export const SEVERITIES = ["warning", "error", "critical"];

const lastWrite = new Map(); // fingerprint -> { at, pending }
const THROTTLE_MS = 30000;
let writing = false;

// Never throws and never waits: errors are recorded in the background
export function recordError({ component = "api", severity = "error", message = "", route = "", code = "" } = {}) {
  try {
    if (mongoose.connection.readyState !== 1) return;
    const comp = COMPONENTS.includes(component) ? component : "api";
    const sev = SEVERITIES.includes(severity) ? severity : "error";
    const msg = sanitize(message) || "Unknown error";
    const rt = sanitize(route, 120);
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const fingerprint = crypto.createHash("sha1").update(`${comp}|${sev}|${msg}|${rt}`).digest("hex").slice(0, 20);
    const now = Date.now();
    const seen = lastWrite.get(fingerprint);
    if (seen && now - seen.at < THROTTLE_MS) {
      seen.pending++;
      return;
    }
    const inc = 1 + (seen?.pending || 0);
    lastWrite.set(fingerprint, { at: now, pending: 0 });
    if (lastWrite.size > 2000) lastWrite.clear();
    writing = true;
    background(AppError.updateOne(
      { fingerprint, day },
      {
        $inc: { count: inc },
        $set: { lastAt: new Date(now), severity: sev },
        $setOnInsert: { component: comp, message: msg, route: rt, code: sanitize(code, 40), firstAt: new Date(now) },
      },
      { upsert: true }
    )
      .catch(() => {})
      .finally(() => (writing = false)));
  } catch {
    /* never let error recording fail a request */
  }
}

// Every console.error in the API (controllers log their caught errors this way) is also kept,
// sanitised, in the error log. Messages from the recorder itself are ignored.
let installed = false;
export function captureConsoleErrors() {
  if (installed) return;
  installed = true;
  const original = console.error.bind(console);
  console.error = (...args) => {
    original(...args);
    if (writing) return;
    try {
      const err = args.find((a) => a instanceof Error);
      const head = args.filter((a) => typeof a === "string").join(" ");
      const text = [head, err ? err.message : ""].filter(Boolean).join(" — ");
      const lower = text.toLowerCase();
      const component = /mongo|database|e11000|buffering timed out|connection/.test(lower) ? "db" : /push/.test(lower) ? "push" : /auth|login|token/.test(lower) ? "auth" : /cron|reminder|digest/.test(lower) ? "cron" : "api";
      recordError({ component, severity: component === "db" ? "critical" : "error", message: text || "Server error", code: err?.code ? String(err.code) : "" });
    } catch {
      /* ignore */
    }
  };
}
