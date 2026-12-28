"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ChevronsLeft,
  Hospital,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ScrollText,
  X,
} from "lucide-react";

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
        collapsed ? "justify-center px-2" : "gap-2.5 px-5",
      )}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-blue-glow">
        <Building2 className="h-5 w-5 text-white" />
      </div>
      {!collapsed ? (
        <div>
          <p className="font-bold leading-none tracking-tight text-foreground">MediCore</p>
          <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
            Platform
          </p>
        </div>
      ) : null}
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
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/40">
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
                    "group relative flex items-center gap-3 rounded-lg text-sm transition-all duration-150",
                    collapsed ? "justify-center px-0 py-2.5" : "px-3 py-2",
                    active
                      ? "bg-brand-600 text-white shadow-blue-glow"
                      : "text-sidebar-foreground hover:bg-brand-50 hover:text-brand-700",
                  )}
                >
                  {active && !collapsed ? (
                    <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-600" />
                  ) : null}
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0",
                      active ? "text-white" : "text-muted-foreground group-hover:text-brand-600",
                    )}
                  />
                  {!collapsed ? (
                    <span
                      className={cn(
                        "flex-1 truncate text-left font-medium",
                        !active && "text-foreground/80",
                      )}
                    >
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
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-[11px] font-semibold text-white">
          {initials(user?.name)}
        </div>
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold leading-tight">
              {user?.name ?? user?.username ?? "Super Admin"}
            </p>
            <p className="truncate text-[10px] leading-tight text-muted-foreground">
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
            "flex w-full items-center gap-3 rounded-lg text-sm text-sidebar-foreground transition-colors hover:bg-rose-50 hover:text-rose-700",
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
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-blue-glow">
                  <Building2 className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="font-bold leading-none text-foreground">MediCore</p>
                  <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                    Platform
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-lg p-2 text-muted-foreground hover:bg-accent"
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
