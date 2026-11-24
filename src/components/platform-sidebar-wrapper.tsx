"use client";

import { useState } from "react";
import PlatformSidebar from "@/components/platform-sidebar";

export default function PlatformSidebarWrapper() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <PlatformSidebar
      collapsed={collapsed}
      toggleCollapse={() => setCollapsed((c) => !c)}
    />
  );
}
