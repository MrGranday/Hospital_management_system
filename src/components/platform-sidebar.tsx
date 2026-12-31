"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronsLeft,
  Hospital,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ScrollText,
  X,
} from "lucide-react";

import { BrandLockup, BrandMark } from "@/components/shared/BrandMark";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/server/auth/actions";

type PlatformUser = { name?: string; username?: string } | null;

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  exact?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Platform",
    items: [
      { href: "/platform", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/platform/hospitals", label: "Hospitals", icon: Hospital },
      { href: "/platform/hospitals/new", label: "Create hospital", icon: PlusCircle, exact: true },
    ],
  },
  {
    label: "Governance",
    items: [{ href: "/platform/audit", label: "Platform audit", icon: ScrollText }],
  },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.href === "/platform/hospitals") {
    return pathname.startsWith("/platform/hospitals") && pathname !== "/platform/hospitals/new";
  }
  if (item.exact) return pathname === item.href;
  return pathname.startsWith(item.href);
}

function initials(name: string | undefined): string {
  if (!name) return "SA";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "SA";
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <div
      className={cn(
        "flex h-16 shrink-0 items-center border-b border-sidebar-border",
        collapsed ? "justify-center px-2" : "px-4",
      )}
    >
      <Link
        href="/platform"
        aria-label="MediCore platform home"
        className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4f0e6]/70"
      >
        {collapsed ? (
          <BrandMark className="h-8 w-8 text-[#f4f0e6]" />
        ) : (
          <BrandLockup
            markClassName="h-8 w-8 text-[#f4f0e6]"
            nameClassName="text-[#f4f0e6]"
            subtitle="Platform"
            subtitleClassName="text-[#8fa7b3]"
          />
        )}
      </Link>
    </div>
  );
}

function Navigation({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav className="sidebar-scroll min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          {!collapsed ? (
            <p className="mb-2 px-3 font-mono text-[9px] uppercase tracking-[0.16em] text-[#7f98a2]">
              {group.label}
            </p>
          ) : null}
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-md text-sm font-medium transition-colors",
                    collapsed ? "justify-center px-0 py-2.5" : "px-3 py-2.5",
                    active
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-[#c9d6dc] hover:bg-sidebar-accent hover:text-white",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-white" : "text-[#9db3be] group-hover:text-white",
                    )}
                  />
                  {!collapsed ? (
                    <span className="flex-1 truncate text-left">
                      {item.label}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function AccountPanel({ user, collapsed }: { user: PlatformUser; collapsed: boolean }) {
  return (
    <div className="shrink-0 border-t border-sidebar-border p-3">
      <div
        className={cn(
          "flex items-center gap-2.5 rounded-lg px-2 py-2",
          collapsed && "justify-center px-0",
        )}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-[11px] font-semibold text-white">
          {initials(user?.name)}
        </div>
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold leading-tight text-white">
              {user?.name ?? user?.username ?? "Super Admin"}
            </p>
            <p className="truncate text-[10px] leading-tight text-[#8fa7b3]">
              {user?.username ?? "Platform owner"}
            </p>
          </div>
        ) : null}
      </div>
      <form action={signOutAction}>
        <button
          type="submit"
          title={collapsed ? "Sign out" : undefined}
          className={cn(
            "flex w-full items-center gap-3 rounded-md text-sm text-[#c9d6dc] transition-colors hover:bg-sidebar-accent hover:text-white",
            collapsed ? "justify-center px-0 py-2.5" : "px-3 py-2",
          )}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          {!collapsed ? <span className="font-medium">Sign out</span> : null}
        </button>
      </form>
    </div>
  );
}

export default function PlatformSidebar({
  collapsed,
  toggleCollapse,
  user,
}: {
  collapsed: boolean;
  toggleCollapse: () => void;
  user: PlatformUser;
}) {
  return (
    <aside
      className={cn(
        "hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all duration-300 ease-out md:flex",
        collapsed ? "w-[76px]" : "w-[260px]",
      )}
    >
      <Brand collapsed={collapsed} />
      <Navigation collapsed={collapsed} />
      <AccountPanel user={user} collapsed={collapsed} />
      <button
        type="button"
        onClick={toggleCollapse}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="flex h-10 shrink-0 items-center justify-center border-t border-sidebar-border text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-white"
      >
        <ChevronsLeft className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")} />
      </button>
    </aside>
  );
}

export function PlatformMobileNav({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: PlatformUser;
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label="Open platform navigation"
        className="fixed left-4 top-4 z-40 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-sm md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close platform navigation"
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden"
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-sidebar text-sidebar-foreground md:hidden">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
              <Link
                href="/platform"
                onClick={() => onOpenChange(false)}
                aria-label="MediCore platform home"
                className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4f0e6]/70"
              >
                <BrandLockup
                  markClassName="h-8 w-8 text-[#f4f0e6]"
                  nameClassName="text-[#f4f0e6]"
                  subtitle="Platform"
                  subtitleClassName="text-[#8fa7b3]"
                />
              </Link>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-md p-2 text-[#9db3be] hover:bg-sidebar-accent hover:text-white"
                aria-label="Close platform navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <Navigation collapsed={false} onNavigate={() => onOpenChange(false)} />
            <AccountPanel user={user} collapsed={false} />
          </aside>
        </>
      ) : null}
    </>
  );
}
