"use client";

import { useState } from "react";

import PlatformSidebar, { PlatformMobileNav } from "@/components/platform-sidebar";

type PlatformUser = { name?: string; username?: string } | null;

export default function PlatformSidebarWrapper({ user }: { user: PlatformUser }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <PlatformSidebar
        collapsed={collapsed}
        toggleCollapse={() => setCollapsed((current) => !current)}
        user={user}
      />
      <PlatformMobileNav open={mobileOpen} onOpenChange={setMobileOpen} user={user} />
    </>
  );
}
