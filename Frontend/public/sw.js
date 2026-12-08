// PrepTrack service worker: lets the app be installed and shows notifications.
// It caches nothing: every page and API call goes to the network, so whatever is deployed
// shows up the next time the app is opened.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  /* network only — let the browser handle every request normally */
});

// A notification from the server (Backend/utils/push.js): { title, body, url, tag }
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "PrepTrack", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/favicon-32.png",
      tag: data.tag || undefined,
      // a grouped update ("3 new questions") replaces an earlier one without buzzing again;
      // on a device that has none yet, it alerts as usual
      renotify: !!data.tag && !data.quiet,
      data: { url: data.url || "/", d: data.d || undefined },
    })
  );
});

// Tapping it opens PrepTrack on the right page (reusing an open window when there is one)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // tell the server which notification was tapped (counted once per device; never delays opening)
  const dispatchId = event.notification.data?.d;
  if (dispatchId) {
    event.waitUntil(
      self.registration.pushManager
        .getSubscription()
        .then((sub) =>
          sub
            ? fetch("/api/push/click", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ d: dispatchId, e: sub.endpoint }), keepalive: true })
            : null
        )
        .catch(() => {})
    );
  }
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.location.origin));
      if (open) {
        open.focus();
        return open.navigate ? open.navigate(url) : null;
      }
      return self.clients.openWindow(url);
    })
  );
});
