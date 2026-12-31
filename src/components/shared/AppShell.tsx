"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BedDouble,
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

import { BrandLockup } from "@/components/shared/BrandMark";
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
    <div className="flex min-h-screen flex-col bg-background text-foreground md:flex-row">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-[#10252c]/55 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-sidebar-border px-4">
          <Link
            href="/app/dashboard"
            onClick={() => setMobileOpen(false)}
            className="min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4f0e6]/70"
            aria-label="MediCore dashboard"
          >
            <BrandLockup
              markClassName="h-8 w-8 text-[#f4f0e6]"
              nameClassName="text-[#f4f0e6]"
              subtitle="Clinic system"
              subtitleClassName="text-[#8fa7b3]"
            />
          </Link>
          <button
            type="button"
            className="rounded-md p-1.5 text-[#9db3be] transition-colors hover:bg-sidebar-accent hover:text-white md:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="shrink-0 border-b border-sidebar-border px-4 py-3.5">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#7f98a2]">
            Hospital workspace
          </p>
          <p className="mt-1.5 truncate text-[13px] font-semibold tracking-[-0.01em] text-[#f4f0e6]">
            {hospitalName}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-[#9db3be]">{roleLabel}</p>
        </div>

        <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
          <p className="px-3 pb-1.5 pt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-[#7f98a2]">
            Menu
          </p>
          {navItems.map((item) => {
            const active = item.page === activePage;
            const Icon = PAGE_ICONS[item.page] ?? LayoutDashboard;
            return (
              <Link
                key={item.page}
                href={item.href}
                prefetch={true}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-[#c9d6dc] hover:bg-sidebar-accent hover:text-white"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-white" : "text-[#8fa7b3]"
                  }`}
                />
                <span className="min-w-0 truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-2.5 border-t border-sidebar-border p-3">
          <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/50 px-3 py-2.5">
            <div className="truncate text-xs font-semibold text-[#f4f0e6]">{userName}</div>
            <div className="mt-0.5 truncate text-[11px] text-[#8fa7b3]">{roleLabel}</div>
          </div>
          <form action={signOutAction}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-2 rounded-md px-3 py-2 text-[#c9d6dc] hover:bg-sidebar-accent hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              aria-controls="app-sidebar"
              className="inline-flex items-center gap-2 rounded-md border border-input bg-card px-2.5 py-1.5 text-sm font-medium transition-colors hover:bg-secondary md:hidden"
            >
              <Menu className="h-4 w-4" />
              Menu
            </button>
            <div className="min-w-0">
              <p className="hidden font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground sm:block">
                Workspace
              </p>
              <div className="truncate text-sm font-semibold tracking-[-0.02em] text-foreground">
                {activeNav?.label ?? "Dashboard"}
              </div>
            </div>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <span className="inline-flex items-center gap-2 rounded border border-border bg-card px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1f5a68]" />
              {roleLabel}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
