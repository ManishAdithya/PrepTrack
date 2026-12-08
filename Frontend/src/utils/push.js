import API, { DEMO_MODE } from "../api";
import { deviceId, reportError, syncDevice } from "./telemetry.js";

// Phone and laptop notifications (Web Push). The server side is Backend/utils/push.js.

const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// Who turned notifications on in this browser. It survives log out, so the same person signing
// back in gets them again without asking; someone else signing in on the device doesn't.
const MARK = "pt_push_user";
const readMark = () => {
  try {
    return localStorage.getItem(MARK) || "";
  } catch {
    return "";
  }
};
const writeMark = (id) => {
  try {
    if (id) localStorage.setItem(MARK, String(id));
    else localStorage.removeItem(MARK);
  } catch {
    /* storage blocked */
  }
};
const signedInId = () => {
  try {
    return JSON.parse(localStorage.getItem("auth_user") || "null")?.id || "";
  } catch {
    return "";
  }
};

let keyCache;
async function serverKey() {
  if (keyCache !== undefined) return keyCache;
  try {
    const { data } = await API.get("/push/key");
    keyCache = data?.key || null;
  } catch {
    keyCache = null;
  }
  return keyCache;
}

const toBytes = (b64) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

const registration = async () => {
  const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  return reg;
};

const deviceLabel = () => {
  const ua = navigator.userAgent;
  const os = /android/i.test(ua) ? "Android" : isIOS() ? "iPhone/iPad" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : /linux/i.test(ua) ? "Linux" : "Device";
  const br = /edg\//i.test(ua) ? "Edge" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "Browser";
  return `${os} · ${br}${isStandalone() ? " (app)" : ""}`;
};

// Where this device stands:
// "on" | "off" | "denied" (blocked in browser settings) | "ios-install" (iPhone: add to Home Screen first)
// | "unsupported" (this browser can't) | "unavailable" (not set up on the server)
export async function pushStatus() {
  if (DEMO_MODE) return "unavailable";
  if (isIOS() && !isStandalone()) return "ios-install";
  if (!supported()) return "unsupported";
  if (!(await serverKey())) return "unavailable";
  if (Notification.permission === "denied") return "denied";
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (!sub || Notification.permission !== "granted") return "off";
    // turned on before the mark existed: it belongs to whoever is signed in
    if (!readMark() && signedInId()) writeMark(signedInId());
    return readMark() === String(signedInId()) ? "on" : "off";
  } catch {
    return "off";
  }
}

// Asks the browser for permission (it shows its own Allow / Block prompt) and registers this device
export async function turnOnPush() {
  const key = await serverKey();
  if (!key) throw new Error("Notifications aren't set up yet.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    syncDevice({ force: true }); // the owner's analytics see the new permission
    throw new Error(permission === "denied" ? "blocked" : "dismissed");
  }
  try {
    const reg = await registration();
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
    await API.post("/push/subscribe", { subscription: sub.toJSON(), device: deviceLabel(), deviceId: deviceId() });
  } catch (err) {
    reportError("push", `Subscribe failed: ${err?.response?.status || ""} ${err?.name || ""} ${err?.message || ""}`);
    throw err;
  }
  writeMark(signedInId());
  syncDevice({ force: true });
  return "on";
}

export async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    await API.post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  writeMark("");
  syncDevice({ force: true });
  return "off";
}

export const sendTestPush = () => API.post("/push/test").then((r) => r.data);

// On log out: the server stops sending this person's notifications to this device (a shared phone
// shouldn't keep getting them). The browser keeps its subscription and the mark, so signing back in
// switches them straight back on (restorePush). Uses the token explicitly because it's about to be removed.
export async function forgetDeviceOnLogout(token) {
  try {
    if (!supported() || !token) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (!sub) return;
    API.post("/push/unsubscribe", { endpoint: sub.endpoint, reason: "logout" }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  } catch {
    /* ignore */
  }
}

// After signing in (and on each app start): if this person turned notifications on in this browser
// before, register the device for them again, quietly. Never asks for permission.
export async function restorePush(userId) {
  try {
    if (DEMO_MODE || !userId || !supported() || readMark() !== String(userId)) return;
    if (Notification.permission !== "granted") return;
    const key = await serverKey();
    if (!key) return;
    const reg = await registration();
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
    await API.post("/push/subscribe", { subscription: sub.toJSON(), device: deviceLabel(), deviceId: deviceId() });
  } catch {
    /* the switch in the account menu still works */
  }
}
