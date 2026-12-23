// Work that finishes after the response has been sent (activity rows, metrics, error log).
// Vercel pauses a function once it has answered, so an unfinished write would sit there until the
// next request and compete with it. waitUntil keeps the instance awake just until the write is done.
// This reads the request context @vercel/functions itself uses; anywhere else the promise simply runs.
export function background(promise) {
  try {
    globalThis[Symbol.for("@vercel/request-context")]?.get?.()?.waitUntil?.(Promise.resolve(promise).catch(() => {}));
  } catch {
    /* tracking must never affect a request */
  }
  return promise;
}

// Start something the answer doesn't depend on (sending notifications) without waiting for it.
// A failure is logged: by then the answer may already have been sent.
export function runInBackground(label, work) {
  background(
    Promise.resolve()
      .then(work)
      .catch((err) => console.error(`${label} failed:`, err?.message || err))
  );
}
