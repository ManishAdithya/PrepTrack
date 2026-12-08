import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import App from "./App.jsx";
import "./index.css";
import { watchForNewVersion } from "./utils/freshBuild.js";
import { startTelemetry, reportError } from "./utils/telemetry.js";

// a tab or installed app left open across a deploy switches to the new version by itself
watchForNewVersion();

// browser errors and "installed as an app" events for the owner's analytics (never blocks anything)
startTelemetry();

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    {/* Vercel Web Analytics: page views and visitors, no cookies */}
    <Analytics />
  </React.StrictMode>
);

// Installable app + notifications: register the (non-caching) service worker (not in the sample-data demo)
if ("serviceWorker" in navigator && import.meta.env.VITE_DEMO !== "true") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch((err) => reportError("sw", `Service worker registration failed: ${err?.name || ""} ${err?.message || ""}`)));
}

// Keep the browser's "install app" offer so the account menu can show an Install button
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.__installPrompt = e;
  window.dispatchEvent(new Event("pt-installable"));
});
