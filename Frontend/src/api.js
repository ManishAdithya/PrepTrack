// src/api.js
import axios from "axios";
import { demoAdapter } from "./demo/mockApi.js";
import { clearSession, savedToken, sessionExpired } from "./utils/session.js";

export const DEMO_MODE = import.meta.env.VITE_DEMO === "true";

// Same-origin "/api": in development Vite forwards it to the backend on :5000 (vite.config.js),
// on Vercel the frontend's vercel.json forwards it to the backend project.
// VITE_API_URL overrides it if the API ever lives somewhere else.
const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

// `npm run demo` serves sample data instead of calling the backend
if (DEMO_MODE) API.defaults.adapter = demoAdapter;

const toSignIn = () => {
  clearSession();
  if (!window.location.pathname.startsWith("/login")) window.location.assign("/login");
};

// These answer the same for everyone. Sent without the token, Vercel's edge can answer them.
const PUBLIC = /^\/(auth\/(login|register|rules)|push\/key|health)$/;

API.interceptors.request.use((req) => {
  if (req.method !== "get") inFlight.clear(); // a read after a change must be a new one
  if (PUBLIC.test(req.url)) return req;
  if (sessionExpired()) {
    toSignIn();
    throw new axios.CanceledError("Session ended");
  }
  const token = savedToken();
  if (token) {
    // ensure header format matches authMiddleware expectation "Bearer <token>"
    req.headers.Authorization = `Bearer ${token}`;
  }
  return req;
});

// A login that has expired (or an account that was removed) answers 401:
// clear it and go back to the sign-in page instead of leaving every page half-broken.
API.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || "";
    const token = savedToken();
    // a late answer to an earlier sign-in must not end the current one
    const current = err.config?.headers?.Authorization === `Bearer ${token}`;
    if (err.response?.status === 401 && token && current && !url.startsWith("/auth/login")) toSignIn();
    return Promise.reject(err);
  }
);

// Several parts of a page often ask for the same thing at the same moment (the bell and the dashboard
// both want announcements). They share one request while it is on its way; nothing is kept afterwards,
// so every page change still gets fresh data.
const inFlight = new Map();
const send = API.get;
const copy = (res) => ({ ...res, data: JSON.parse(JSON.stringify(res.data ?? null)) });
API.get = (url, config) => {
  if (config) return send(url, config);
  const key = `${savedToken()} ${url}`;
  let entry = inFlight.get(key);
  if (!entry) {
    entry = { shared: false };
    entry.promise = send(url).finally(() => inFlight.get(key) === entry && inFlight.delete(key));
    inFlight.set(key, entry);
  } else entry.shared = true;
  // each caller gets its own copy, so one sorting or editing the list can't affect another
  return entry.promise.then((res) => (entry.shared ? copy(res) : res));
};

// Wakes a sleeping server while someone is still typing their password, so signing in isn't slow.
// Needs no sign-in and no data.
export const wakeServer = () => {
  if (!DEMO_MODE) send("/health").catch(() => {});
};

// Tells the backend a student opened a material, for the owner's activity numbers. Never blocks the link.
export const markOpened = (id) => {
  if (id) API.post(`/upload/${id}/open`).catch(() => {});
};

export default API;
