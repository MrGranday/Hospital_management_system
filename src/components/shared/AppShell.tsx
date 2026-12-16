"use client";

import Link from "next/link";
import { LogOut, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { getNavForRole, ROLE_LABELS, type FixedRole } from "@/lib/auth/roles";
import type { AppPageKey } from "@/lib/app-routes";
import { signOutAction } from "@/server/auth/actions";

export type SimpleShellProps = {
  activePage: AppPageKey;
  hospitalName: string;
  userName: string;
  role: string;
  hasIpd: boolean;
  children: ReactNode;
};

export function AppShell({
  activePage,
  hospitalName,
  userName,
  role,
  hasIpd,
  children,
}: SimpleShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navItems = getNavForRole(role, hasIpd);
  const roleLabel = ROLE_LABELS[role as FixedRole] ?? role;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-border bg-card flex flex-col transition-transform md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-4">
          <div className="min-w-0">
            <div className="truncate text-base font-bold">{hospitalName}</div>
            <div className="text-xs text-muted-foreground">{roleLabel}</div>
          </div>
          <button
            type="button"
            className="md:hidden p-1 text-muted-foreground"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = item.page === activePage;
            return (
              <Link
                key={item.page}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-muted"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2">
          <div className="px-2 text-xs text-muted-foreground truncate">{userName}</div>
          <form action={signOutAction}>
            <Button type="submit" variant="outline" className="w-full justify-start gap-2">
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2 text-sm font-medium"
          >
            <Menu className="h-5 w-5" />
            Menu
          </button>
          <span className="text-sm font-semibold truncate">{hospitalName}</span>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
