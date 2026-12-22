import React from "react";
import { NavLink } from "react-router-dom";
import { motion } from "framer-motion";
import { LogOut } from "lucide-react";

// Logo: black bolt on an electric-yellow tile + bold wordmark
export function Brand({ subtitle = "", compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/logo.svg" alt="PrepTrack logo" width={36} height={36} className="h-9 w-9 shrink-0" />
      {!compact && (
        <div className="leading-tight">
          <div className="font-display text-xl font-extrabold uppercase text-white">PrepTrack</div>
          {subtitle && <div className="text-xs text-zinc-400">{subtitle}</div>}
        </div>
      )}
    </div>
  );
}

// Shared desktop sidebar for the student and admin portals. The links hang off one wire;
// a live node slides along it to the page you are on.
export default function NavSidebar({ sections, subtitle, footer, onLogout }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/90 md:flex">
      <div className="flex h-16 items-center px-5">
        <Brand subtitle={subtitle} />
      </div>

      <nav className="fade-edges fade-bottom flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {sections.map((section) => (
          <div key={section.title}>
            <div className="mb-2 px-3 text-xs text-zinc-500">
              {section.title}
            </div>
            <div className="relative space-y-0.5 before:absolute before:inset-y-3 before:left-[9px] before:w-0.5 before:bg-ink-600">
              {section.links.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.end ?? true}
                  className={({ isActive }) =>
                    `relative flex items-center gap-3 rounded-lg py-2.5 pl-8 pr-3 text-[15px] font-medium transition-colors ${
                      isActive ? "bg-accent/[0.09] text-white" : "text-zinc-400 hover:bg-white/[0.03] hover:text-white"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <motion.span
                          layoutId={`node-${subtitle}`}
                          transition={{ type: "spring", stiffness: 380, damping: 30 }}
                          className="absolute left-1 top-[calc(50%-6px)] h-3 w-3 rounded-full bg-accent shadow-[0_0_14px_2px_rgb(var(--accent)/0.6)]"
                        />
                      ) : (
                        <span className="absolute left-1.5 top-[calc(50%-4px)] h-2 w-2 rounded-full border-2 border-ink-600 bg-ink-900" />
                      )}
                      <l.icon size={17} className={isActive ? "text-accent" : ""} />
                      <span>{l.label}</span>
                      {l.badge && (
                        <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-black">{l.badge}</span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-white/[0.06] p-3">
        {footer}
        <button
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-400 transition hover:bg-rose-500/10 hover:text-rose-300"
        >
          <LogOut size={17} />
          Log out
        </button>
      </div>
    </aside>
  );
}
