import React from "react";
import { ShieldCheck } from "lucide-react";

// Marks forum posts and replies written by the site owner, the main admin over the class
export default function AdminBadge({ className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded bg-accent px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-black ${className}`}
      title="PrepTrack admin"
    >
      <ShieldCheck size={11} aria-hidden="true" /> Admin
    </span>
  );
}

// The owner's picture in the forum: a shield instead of their initials, so their name never shows
export function AdminAvatar({ size = 40 }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-accent text-black shadow-[0_0_16px_rgba(255,178,112,0.45)]"
      style={{ width: size, height: size }}
      aria-label="Admin"
    >
      <ShieldCheck size={Math.round(size * 0.5)} aria-hidden="true" />
    </div>
  );
}
