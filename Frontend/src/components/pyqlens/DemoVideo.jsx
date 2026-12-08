import React, { useEffect, useRef, useState } from "react";
import { Film } from "lucide-react";
import { trackPyqLens } from "../../utils/pyqLens.js";

// The PYQ Lens demo video. Nothing is fetched until the card is near the screen (then only the
// poster), and the video itself streams only when the student presses play (preload="none").
// Native controls give play/pause, seeking and fullscreen. With no video, or if it fails, a placeholder.
export default function DemoVideo({ src, poster, caption }) {
  const box = useRef(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const played = useRef(false);
  const completed = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    if (!("IntersectionObserver" in window)) {
      setNear(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const showVideo = near && src && !failed;
  return (
    <figure className="min-w-0">
      <div ref={box} className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-ink-950 shadow-[0_20px_60px_-20px_rgba(255,214,10,0.18)]">
        {showVideo ? (
          <video
            className="h-full w-full bg-black object-contain"
            controls
            playsInline
            preload="none"
            poster={poster || undefined}
            onPlay={() => {
              if (played.current) return;
              played.current = true;
              trackPyqLens("video_play");
            }}
            onEnded={() => {
              if (completed.current) return;
              completed.current = true;
              trackPyqLens("video_complete");
            }}
            onError={() => setFailed(true)}
          >
            <source src={src} type="video/mp4" onError={() => setFailed(true)} />
          </video>
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            {near && poster && <img src={poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-25" />}
            <div className="relative flex flex-col items-center gap-2 px-6 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-black/60 text-accent">
                <Film size={18} aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-white">{src && failed ? "The demo video couldn't load" : near ? "Demo video coming soon" : ""}</span>
              {src && failed && <span className="text-xs text-zinc-400">Check your connection and reopen the dashboard.</span>}
            </div>
          </div>
        )}
      </div>
      {caption && <figcaption className="mt-3 text-sm leading-relaxed text-zinc-400">{caption}</figcaption>}
    </figure>
  );
}
