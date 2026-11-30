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
