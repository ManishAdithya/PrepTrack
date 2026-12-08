import API, { DEMO_MODE } from "../api";

// Background reports for the owner's analytics: whether this browser runs PrepTrack as an installed
// app (PWA), where its notification permission stands, and browser errors. Nothing here asks the
// student for anything, nothing waits on the network, and every failure is ignored.
//
// The device id is a random value kept in this browser's storage. It identifies "this browser on
// this device" so one student's phone and laptop are told apart; it is not a fingerprint.

const DEVICE_KEY = "pt_device_id";
const SYNC_KEY = "pt_device_sync";
const INSTALLED_KEY = "pt_installed_pending";
const RESYNC_MS = 12 * 3600 * 1000;

const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* storage blocked */
    }
  },
};

export function deviceId() {
  let id = store.get(DEVICE_KEY);
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = (crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).replace(/[^A-Za-z0-9-]/g, "");
    store.set(DEVICE_KEY, id);
  }
  return id;
}

export const isStandalone = () => {
  try {
    return window.matchMedia?.("(display-mode: standalone)").matches || window.matchMedia?.("(display-mode: fullscreen)").matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
};
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const signedIn = () => {
  try {
    const u = JSON.parse(localStorage.getItem("auth_user") || "null");
    return localStorage.getItem("token") && u ? u : null;
  } catch {
    return null;
  }
};

// What this browser can tell about notifications, without ever asking for permission
async function pushState() {
  const out = { permission: "unsupported", subscribed: false, endpoint: null, swRegistered: false };
  try {
    if ("Notification" in window) out.permission = Notification.permission || "unknown";
    if (!("serviceWorker" in navigator)) return out;
    const reg = await navigator.serviceWorker.getRegistration();
    out.swRegistered = !!reg;
    if (reg && "pushManager" in reg) {
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        out.subscribed = true;
        out.endpoint = sub.endpoint;
      }
    }
  } catch {
    out.permission = out.permission === "unsupported" ? "unknown" : out.permission;
  }
  return out;
}

let syncing = null;

// Sends this browser's state for the signed-in student. Written at most every 12 hours, or when
// something changed, or on the first standalone launch of each (India-time) day.
export function syncDevice({ force = false } = {}) {
  if (DEMO_MODE) return Promise.resolve();
  const user = signedIn();
  if (!user || user.isOwner) return Promise.resolve();
  syncing ||= (async () => {
    try {
      const state = await pushState();
      const standalone = isStandalone();
      const installed = store.get(INSTALLED_KEY) === "1";
      const sig = JSON.stringify({ u: user.id, standalone, p: state.permission, s: state.subscribed, e: state.endpoint ? state.endpoint.slice(-16) : "" });
      let last = {};
      try {
        last = JSON.parse(store.get(SYNC_KEY) || "{}");
      } catch {
        last = {};
      }
      const today = istToday();
      const due = force || installed || last.sig !== sig || Date.now() - (last.at || 0) > RESYNC_MS || (standalone && last.standaloneDay !== today);
      if (!due) return;
      await API.post("/analytics/device", {
        deviceId: deviceId(),
        standalone,
        installed,
        iosHint: isIOS(),
        permission: state.permission,
        subscribed: state.subscribed,
        endpoint: state.endpoint,
        swRegistered: state.swRegistered,
      });
      store.set(SYNC_KEY, JSON.stringify({ sig, at: Date.now(), standaloneDay: standalone ? today : last.standaloneDay }));
      if (installed) store.set(INSTALLED_KEY, null);
    } catch {
      /* try again next time */
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

// ---- browser errors ----
const sentErrors = new Set();
const API_BASE = import.meta.env.VITE_API_URL || "/api";

export function reportError(component, message, severity = "error") {
  try {
    if (DEMO_MODE) return;
    const text = String(message || "").slice(0, 400);
    if (!text || sentErrors.has(text) || sentErrors.size >= 8) return;
    sentErrors.add(text);
    fetch(`${API_BASE}/analytics/error`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ component, severity, message: text, page: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

const IGNORED = /ResizeObserver loop|Script error\.?$|Non-Error promise rejection|AbortError|cancel(l)?ed/i;

// Installed once from main.jsx
export function startTelemetry() {
  if (DEMO_MODE) return;
  window.addEventListener("error", (e) => {
    if (e.filename && !e.filename.startsWith(window.location.origin)) return; // extensions, other sites
    const msg = e.message || e.error?.message;
    if (msg && !IGNORED.test(msg)) reportError("frontend", `${e.error?.name || "Error"}: ${msg}`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    const msg = r?.message || (typeof r === "string" ? r : "");
    // failed API calls are already counted on the server
    if (!msg || r?.isAxiosError || IGNORED.test(msg)) return;
    reportError("frontend", `Unhandled rejection: ${msg}`);
  });
  // A confirmed installation. If nobody is signed in yet, it's sent with the next sync.
  window.addEventListener("appinstalled", () => {
    store.set(INSTALLED_KEY, "1");
    syncDevice({ force: true });
  });
  // An app left open for days still records each day's standalone use
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncDevice();
  });
}
