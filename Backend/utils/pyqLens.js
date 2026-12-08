// What the PYQ Lens card on a student's dashboard should show, decided on the server.
//   hint      before the launch time, until the owner reveals the teaser: a small "reveal coming soon"
//             card at the top of the dashboard, nothing more
//   teaser    before the launch time, once revealed: countdown, what to expect, contribute
//   launching the launch time has passed but the owner hasn't released it (or switched it off again)
//   live      the launch time has passed and the owner has released it
//   hidden    the owner has hidden the teaser (only before release)
import { LAUNCH_AT, DEFAULT_VIDEO_URL, DEFAULT_POSTER_URL, URL_MAX } from "../config/pyqLens.js";

export const STATES = ["hint", "teaser", "launching", "live", "hidden"];

export function resolveState(flag, now = new Date()) {
  const released = !!flag?.released;
  const launched = now.getTime() >= LAUNCH_AT.getTime();
  if (launched && released) return "live";
  if (flag && flag.teaserVisible === false) return "hidden";
  if (launched) return "launching";
  return flag?.teaserRevealed ? "teaser" : "hint";
}

export function videoOf(flag) {
  if (flag?.videoDisabled) return { src: null, poster: flag?.posterUrl || DEFAULT_POSTER_URL };
  return { src: flag?.videoUrl || DEFAULT_VIDEO_URL, poster: flag?.posterUrl || DEFAULT_POSTER_URL };
}

// A video or poster address the owner typed: https:// anywhere, or a path on PrepTrack itself.
// Returns the cleaned value, "" to reset to the default, or null when it isn't acceptable.
export function cleanMediaUrl(value) {
  if (value === undefined) return undefined;
  if (value === null) return "";
  const v = String(value).trim();
  if (!v) return "";
  if (v.length > URL_MAX || /[\s"'<>\\]/.test(v)) return null;
  if (v.startsWith("/") && !v.startsWith("//")) return v;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}
