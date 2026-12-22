import React, { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import AdminSidebar, { adminSections } from "../components/admin/AdminSidebar.jsx";
import AdminTopbar from "../components/admin/AdminTopbar.jsx";
import MobileNav from "../components/MobileNav.jsx";
import CommandPalette from "../components/CommandPalette.jsx";
import AuroraBackground from "../components/AuroraBackground.jsx";
import PageFlow from "../components/PageFlow.jsx";
import StarBar from "../components/StarBar.jsx";

const allLinks = adminSections.flatMap((s) => s.links);
const mobileLinks = allLinks.slice(0, 5).map((l) => ({ ...l, short: l.short || l.label.split(" ")[0] }));

export default function AdminLayout() {
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const title = allLinks.find((l) => l.to === location.pathname)?.label || "Admin";

  return (
    <div className="relative min-h-screen text-zinc-100">
      <AuroraBackground />
      <div className="flex">
        <AdminSidebar />
        <main className="min-w-0 flex-1 overflow-x-clip">
          <AdminTopbar title={title} onOpenSearch={() => setSearchOpen(true)} />
          <StarBar />
          <PageFlow
            id={location.pathname}
            className="mx-auto max-w-6xl px-4 pt-5 pb-safe md:px-8 md:pt-8 md:pb-12"
          >
            <Outlet />
          </PageFlow>
        </main>
      </div>
      <MobileNav links={mobileLinks} />
      <CommandPalette open={searchOpen} setOpen={setSearchOpen} links={allLinks} />
    </div>
  );
}
