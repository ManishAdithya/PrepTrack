import API, { DEMO_MODE } from "../api";

// Phone and laptop notifications (Web Push). The server side is Backend/utils/push.js.

const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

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
    return sub && Notification.permission === "granted" ? "on" : "off";
  } catch {
    return "off";
  }
}

// Asks the browser for permission (it shows its own Allow / Block prompt) and registers this device
export async function turnOnPush() {
  const key = await serverKey();
  if (!key) throw new Error("Notifications aren't set up yet.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "blocked" : "dismissed");
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
  await API.post("/push/subscribe", { subscription: sub.toJSON(), device: deviceLabel() });
  return "on";
}

export async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    await API.post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return "off";
}

export const sendTestPush = () => API.post("/push/test").then((r) => r.data);

// On log out: this device stops getting the person's notifications (a shared phone shouldn't keep them).
// Uses the token explicitly because it's about to be removed.
export async function forgetDeviceOnLogout(token) {
  try {
    if (!supported() || !token) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (!sub) return;
    API.post("/push/unsubscribe", { endpoint: sub.endpoint }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    sub.unsubscribe().catch(() => {});
  } catch {
    /* ignore */
  }
}
