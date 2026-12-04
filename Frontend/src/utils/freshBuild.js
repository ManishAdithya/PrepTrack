// After a deploy, the app's files get new names and the old ones stop existing. A tab or installed
// app that stayed open from before still asks for the old names (for example the upload helper,
// which loads only when you upload), and that fails. So: notice when a newer version is live, and
// reload into it at a safe moment (the next page change), or right away if a file already failed.

const RELOAD_KEY = "pt_reloaded_for_update";

// the main script of the version running in this tab, e.g. "/assets/index-U1uObC3q.js"
const runningScript = () =>
  document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute("src") || "";

let stale = false;
let checking = null;

// Is a newer version deployed than the one in this tab?
export function checkForNewVersion() {
  const mine = runningScript();
  if (!mine || stale) return Promise.resolve(stale); // local development has no built files
  checking ??= fetch("/", { cache: "no-store" })
    .then((r) => r.text())
    .then((html) => {
      const live = html.match(/\/assets\/index-[\w-]+\.js/)?.[0];
      if (live && live !== mine) stale = true;
      return stale;
    })
    .catch(() => stale)
    .finally(() => (checking = null));
  return checking;
}

export const isOutdated = () => stale;

// Reload into the new version, at most once a minute (so a real outage can't cause a reload loop)
export function reloadIntoNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* storage blocked: still reload */
  }
  window.location.reload();
  return true;
}

// A lazily loaded file couldn't be fetched (the classic sign of an old version still running)
export const isMissingFileError = (err) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to fetch/i.test(
    String(err?.message || err)
  );

// Call once at start: check when the app comes back to the screen, and every 15 minutes while open
export function watchForNewVersion() {
  if (!runningScript()) return;
  // Vite tells us when a lazily loaded file fails to load
  window.addEventListener("vite:preloadError", (e) => {
    e.preventDefault();
    reloadIntoNewVersion();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForNewVersion();
  });
  setInterval(checkForNewVersion, 15 * 60 * 1000);
  checkForNewVersion();
}
