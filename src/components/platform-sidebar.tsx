"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LogOut } from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  activeExact?: boolean;
  iconName?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Platform",
    items: [
      { href: "/platform", label: "Dashboard", icon: BuildingIcon, activeExact: true, iconName: "Building" },
      { href: "/platform/hospitals", label: "Hospitals", icon: HospitalIcon, iconName: "Hospital" },
      { href: "/platform/audit", label: "Audit Log", icon: FileTextIcon, iconName: "FileText" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/login", label: "Sign out", icon: LogOut, iconName: "LogOut" },
    ],
  },
];

function BuildingIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M23 19v-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4z" />
      <path d="M21 15v-2a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v2z" />
      <path d="M3 3h18v16H3z" />
      <path d="M13 3h8v16h-8z" />
      <path d="M7 3h8v16H7z" />
    </svg>
  );
}

function HospitalIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function FileTextIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <line x1="10" y1="9" x2="8" y2="9" />
    </svg>
  );
}

function renderIcon(iconName: string, active: boolean, className?: string) {
  const color = active ? "currentColor" : "currentColor";
  switch (iconName) {
    case "Building":
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke={active ? "currentColor" : "currentColor"}
          strokeWidth={active ? 0 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          {active ? (
            <>
              <path d="M23 19v-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4z" />
              <path d="M21 15v-2a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v2z" />
              <path d="M3 3h18v16H3z" />
              <path d="M13 3h8v16h-8z" />
              <path d="M7 3h8v16H7z" />
            </>
          ) : (
            <>
              <path d="M23 19v-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4z" />
              <path d="M21 15v-2a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v2z" />
              <path d="M3 3h18v16H3z" />
              <path d="M13 3h8v16h-8z" />
              <path d="M7 3h8v16H7z" />
            </>
          )}
        </svg>
      );
    case "Hospital":
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke={active ? "currentColor" : "currentColor"}
          strokeWidth={active ? 0 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          {active ? (
            <>
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" fill="currentColor" />
            </>
          ) : (
            <>
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </>
          )}
        </svg>
      );
    case "FileText":
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke={active ? "currentColor" : "currentColor"}
          strokeWidth={active ? 0 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          {active ? (
            <>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill="currentColor" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <line x1="10" y1="9" x2="8" y2="9" />
            </>
          ) : (
            <>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <line x1="10" y1="9" x2="8" y2="9" />
            </>
          )}
        </svg>
      );
    case "LogOut":
      return <LogOut className={className} />;
    default:
      return <LogOut className={className} />;
  }
}

export default function PlatformSidebar({
  collapsed,
  toggleCollapse,
}: {
  collapsed: boolean;
  toggleCollapse: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (item: NavItem) => {
    if (item.activeExact) return pathname === item.href;
    return pathname.startsWith(item.href) && item.href !== "/login";
  };

  return (
    <aside
      className={
        "hidden md:flex h-screen flex-col bg-sidebar text-sidebar-foreground shrink-0 border-r border-border transition-all duration-300"
      }
      style={{ width: collapsed ? 72 : 260 }}
    >
      {/* Brand */}
      <div className="h-16 flex items-center border-b border-border shrink-0 px-4">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center shrink-0">
          <BuildingIcon className="h-5 w-5 text-white" />
        </div>
        {!collapsed && (
          <div className="ml-3 animate-fade-in">
            <p className="font-bold text-foreground tracking-tight leading-none">MediCore</p>
            <p className="text-[10px] text-muted-foreground mt-0.5 uppercase tracking-wider">
              Platform
            </p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 min-h-0 overflow-y-auto py-4 px-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-4 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-2">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={(e) => {
                      if (item.href === "/login") {
                        e.preventDefault();
                        router.push(item.href);
                      }
                    }}
                    className={
                      "flex items-center gap-3 rounded-lg text-sm transition-colors block" +
                      (active
                        ? " bg-indigo-600 text-white shadow-indigo-glow"
                        : collapsed
                          ? "text-sidebar-foreground/60 hover:text-indigo-600 hover:bg-indigo-50"
                          : "text-sidebar-foreground hover:text-indigo-600 hover:bg-indigo-50")
                    }
                  >
                    <div className="flex items-center justify-center w-8 shrink-0">
                      {renderIcon(item.iconName ?? "LogOut", active, "h-4 w-4")}
                    </div>
                    {!collapsed && (
                      <span className="flex-1 text-left truncate font-medium">
                        {item.label}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Collapse toggle */}
      <div className="h-12 border-t border-border flex items-center justify-center px-4">
        <button
          onClick={toggleCollapse}
          className="w-full h-10 flex items-center justify-center rounded-md text-sidebar-foreground/60 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-4 w-4 transform transition-transform ${
              collapsed ? "rotate-180" : ""
            }`}
          >
            <polyline points="9 17 15 21 21 15" />
            <polyline points="9 7 15 3 21 9" />
          </svg>
        </button>
      </div>
    </aside>
  );
}

export function PlatformTopBar({
  user,
  onSignOut,
}: {
  user: { name?: string; username?: string } | null;
  onSignOut: () => void;
}) {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto max-w-6xl flex items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-2">
          <BuildingIcon className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold text-foreground">MediCore Platform</span>
        </div>
        <div className="flex items-center gap-3">
          {user && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{user.name ?? user.username ?? "Super Admin"}</span>
            </div>
          )}
          <button
            onClick={onSignOut}
            className="inline-flex h-8 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
