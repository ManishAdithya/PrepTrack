import React from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { LayoutDashboard, MessagesSquare, Megaphone } from "lucide-react";
import { Brand } from "../components/NavSidebar.jsx";
import AccountMenu from "../components/AccountMenu.jsx";
import PageFlow from "../components/PageFlow.jsx";
import AuroraBackground from "../components/AuroraBackground.jsx";

// The owner's website: the dashboard, the class forum and announcements, under one header
const TABS = [
  { to: "/owner", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/owner/forum", label: "Forum", icon: MessagesSquare },
  { to: "/owner/announcements", label: "Announcements", icon: Megaphone },
];

export default function OwnerLayout() {
  const { pathname } = useLocation();
  return (
    <div className="relative min-h-screen text-zinc-100">
      <AuroraBackground />
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:h-16 md:px-8">
          <Brand compact />
          <div className="hidden font-display text-xl font-extrabold uppercase text-white sm:block">Owner</div>
          <nav className="ml-1 flex items-center gap-1 sm:ml-4" aria-label="Owner pages">
            {TABS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                aria-label={label}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition ${
                    isActive ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white"
                  }`
                }
              >
                <Icon size={15} /> <span className={to === "/owner" ? "" : "hidden sm:inline"}>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <AccountMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-5 md:px-8 md:pt-8">
        <PageFlow id={pathname}>
          <Outlet />
        </PageFlow>
      </main>
    </div>
  );
}
