// PYQ Lens × PrepTrack: the launch settings that are fixed in code.
// What the owner can change (release switch, teaser visibility, demo video) lives in the
// FeatureFlag document with key FEATURE_KEY and is edited from the owner dashboard.

export const FEATURE_KEY = "pyq-lens";

// 25 January 2027, 12:00 AM India time (UTC+05:30) = 24 January 2027, 18:30 UTC.
// The countdown and the server's state decision both use this one instant.
export const LAUNCH_AT = new Date(Date.UTC(2027, 0, 24, 18, 30, 0));

// The demo video recorded for PYQ Lens (1080p MP4, 1:52, about 20 MB) as published in the
// PYQ Lens repository. Served with range requests, so a student who presses play streams it
// and nobody downloads it on page load. The owner can point the teaser at another copy
// (for example a smaller re-encode) from the owner dashboard.
export const DEFAULT_VIDEO_URL = "https://raw.githubusercontent.com/ManishAdithya/pyq-lens/main/demo/pyq-lens-demo.mp4";
// A real PYQ Lens screenshot (the subject overview), shipped with the frontend
export const DEFAULT_POSTER_URL = "/pyq-lens/poster.webp";

// The only events the app may report, and how many of each one student can add per day.
// Countdown ticks, re-renders and page refreshes are never events.
export const EVENTS = {
  hint_impression: 6, // the small "reveal coming soon" hint was on screen (once per app session)
  teaser_impression: 6, // the teaser was on screen (once per app session)
  video_play: 10, // pressed play on the demo video (once per page view)
  video_complete: 10, // watched the demo to the end
  contribute_click: 10, // tapped "Contribute PYQs"
  contribute_upload: 20, // uploaded a PYQ from the form the teaser opened
  launch_view: 6, // saw the "launching shortly" or live card
};

export const URL_MAX = 500;
