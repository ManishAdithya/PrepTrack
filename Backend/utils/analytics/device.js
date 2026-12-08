// Coarse device description from the browser's user agent: platform family and browser family only.
// No version numbers, screen sizes or other fingerprinting details are kept.

export function platformOf(ua = "", hint = "") {
  const s = String(ua);
  if (/android/i.test(s)) return "android";
  if (/iphone|ipad|ipod/i.test(s) || hint === "ios") return "ios";
  if (/windows|macintosh|mac os x|linux|cros/i.test(s)) return "desktop";
  return "other";
}

export function browserOf(ua = "") {
  const s = String(ua);
  if (/edg(e|a|ios)?\//i.test(s)) return "Edge";
  if (/samsungbrowser/i.test(s)) return "Samsung Internet";
  if (/opr\/|opera/i.test(s)) return "Opera";
  if (/firefox|fxios/i.test(s)) return "Firefox";
  if (/chrome|crios|chromium/i.test(s)) return "Chrome";
  if (/safari/i.test(s)) return "Safari";
  return "Other";
}

// The labels the app already stored on push subscriptions: "Android · Chrome (app)"
export function parseLegacyLabel(label = "") {
  const s = String(label);
  const platform = /android/i.test(s) ? "android" : /iphone|ipad/i.test(s) ? "ios" : /windows|mac|linux/i.test(s) ? "desktop" : "other";
  const browser = (s.split("·")[1] || "").replace(/\(app\)/i, "").trim() || "Other";
  return { platform, browser, standalone: /\(app\)\s*$/i.test(s) };
}

export const PERMISSIONS = ["granted", "denied", "default", "unsupported", "unknown"];
export const normPermission = (p) => (PERMISSIONS.includes(p) ? p : "unknown");
