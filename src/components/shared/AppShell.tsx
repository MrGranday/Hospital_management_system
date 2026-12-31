"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BedDouble,
  Building2,
  CalendarCheck2,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Receipt,
  Settings,
  Stethoscope,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { getNavForRole, ROLE_LABELS, type FixedRole } from "@/lib/auth/roles";
import type { AppPageKey } from "@/lib/app-routes";
import { signOutAction } from "@/server/auth/actions";

const PAGE_ICONS: Record<AppPageKey, React.ElementType> = {
  dashboard: LayoutDashboard,
  patients: Users,
  appointments: CalendarCheck2,
  opd: Stethoscope,
  cashier: Receipt,
  pharmacy: Pill,
  lab: FlaskConical,
  ipd: BedDouble,
  finance: Wallet,
  settings: Settings,
  staff: UserCheck,
  "activity-log": Activity,
};

export type SimpleShellProps = {
  hospitalName: string;
  userName: string;
  role: string;
  hasIpd: boolean;
  children: ReactNode;
};

export function AppShell({
  hospitalName,
  userName,
  role,
  hasIpd,
  children,
}: SimpleShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const navItems = getNavForRole(role, hasIpd);
  const roleLabel = ROLE_LABELS[role as FixedRole] ?? role;
  const activePage = (pathname.split("/")[2] as AppPageKey | undefined) ?? "dashboard";
  const activeNav = navItems.find((n) => n.page === activePage);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col transition-transform md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-sidebar-border px-4 py-4 bg-sidebar/95 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground shadow-sm">
              <Building2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold tracking-tight text-white">
                {hospitalName}
              </div>
              <div className="truncate text-xs text-[#9DB3BE]">{roleLabel}</div>
            </div>
          </div>
          <button
            type="button"
            className="md:hidden p-1.5 text-[#9DB3BE] hover:text-white rounded-md hover:bg-sidebar-accent transition-colors"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 p-2">
          {navItems.map((item) => {
            const active = item.page === activePage;
            const Icon = PAGE_ICONS[item.page] ?? LayoutDashboard;
            return (
              <Link
                key={item.page}
                href={item.href}
                prefetch={true}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                    : "text-[#C9D6DC] hover:bg-sidebar-accent hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-sidebar-border p-3 space-y-2">
          <div className="px-2">
            <div className="flex items-center gap-2">
              <div className="truncate text-xs font-medium text-white">{userName}</div>
            </div>
            <div className="text-[11px] text-[#8FA7B3]">{roleLabel}</div>
          </div>
          <form action={signOutAction}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2 border-sidebar-border bg-sidebar-accent text-white hover:bg-[#243D49] hover:text-white rounded-lg px-3 py-2"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3 md:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden inline-flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm font-medium hover:bg-accent transition-colors"
            >
              <Menu className="h-4 w-4" />
              Menu
            </button>
            <div className="truncate text-sm font-semibold text-foreground">
              {activeNav?.label ?? "Dashboard"}
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center rounded-md border border-border bg-background px-2.5 py-1 font-medium text-foreground">
              <div className="h-2 w-2 rounded-full bg-[#15803D] mr-1.5" />
              {roleLabel}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
