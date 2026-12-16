"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  CalendarPlus,
  Stethoscope,
  Ambulance,
  Bed,
  FileText,
  HeartPulse,
  Receipt,
  Pill,
  FlaskConical,
  Radio,
  Boxes,
  Wallet,
  UserCog,
  FileBarChart,
  Settings,
  Search,
  Bell,
  Menu,
  X,
  ChevronDown,
  LogOut,
  CalendarDays,
  ChevronsLeft,
  Command,
  CircleDot,
  AlertTriangle,
  CheckCircle2,
  Info,
  AlertCircle,
  ShoppingCart,
  RotateCcw,
  Droplet,
  History,
  Shield,
  Sun,
  Moon,
  Package,
  Banknote,
  Tags,
} from "lucide-react";
import { useAppStore, type PageKey } from "@/store/app-store";
import { pageFromPath, pagePath } from "@/lib/app-routes";
import { permissionSatisfied } from "@/lib/permissions/catalog";
import { ROLE_LABELS } from "@/lib/rbac";
import type { NotificationFeedItem } from "@/lib/notifications";
import { getNotificationFeedAction } from "@/server/notifications/actions";
import { ModalHost } from "./ModalHost";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/theme";
import { prefetchModuleChunk } from "@/lib/prefetch/module-prefetch";
import { signOutAction } from "@/server/auth/actions";

interface NavItem {
  key: PageKey;
  label: string;
  icon: React.ElementType;
  badge?: number | string;
  permission?: string;
  requiredModule?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Clinical",
    items: [
      { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      {
        key: "patients",
        label: "Patients",
        icon: Users,
        permission: "reception:patient:read",
        requiredModule: "reception",
      },
      {
        key: "appointments",
        label: "Appointments",
        icon: CalendarPlus,
        permission: "reception:appointment:read",
        requiredModule: "reception",
      },
      {
        key: "opd",
        label: "OPD / Outpatient",
        icon: Stethoscope,
        permission: "opd:visit:read",
        requiredModule: "opd",
      },
      {
        key: "emergency",
        label: "Emergency",
        icon: Ambulance,
        permission: "inpatient:emergency:read",
        requiredModule: "inpatient",
      },
      {
        key: "ipd",
        label: "IPD / Inpatient",
        icon: Bed,
        permission: "inpatient:admission:read",
        requiredModule: "inpatient",
      },
      { key: "emr", label: "EMR", icon: FileText, permission: "opd:visit:read", requiredModule: "opd" },
      {
        key: "nursing",
        label: "Nursing",
        icon: HeartPulse,
        permission: "inpatient:task:read",
        requiredModule: "inpatient",
      },
    ],
  },
  {
    label: "Revenue & Supply",
    items: [
      {
        key: "billing",
        label: "Billing",
        icon: Receipt,
        permission: "finance:invoice:read",
        requiredModule: "finance",
      },
      {
        key: "cashier",
        label: "Cashier",
        icon: Banknote,
        permission: "finance:payment:create",
        requiredModule: "finance",
      },
      {
        key: "services",
        label: "Services & Pricing",
        icon: Tags,
        permission: "finance:invoice:read",
        requiredModule: "finance",
      },
      {
        key: "pharmacy",
        label: "Pharmacy",
        icon: Pill,
        permission: "pharmacy:prescription:read",
        requiredModule: "pharmacy",
      },
      {
        key: "lab",
        label: "Laboratory",
        icon: FlaskConical,
        permission: "lab:order:read",
        requiredModule: "lab",
      },
      {
        key: "radiology",
        label: "Radiology",
        icon: Radio,
        permission: "radiology:order:read",
        requiredModule: "radiology",
      },
      {
        key: "inventory",
        label: "Inventory",
        icon: Boxes,
        permission: "inventory:item:read",
        requiredModule: "inventory",
      },
      {
        key: "purchases",
        label: "Purchases & Returns",
        icon: ShoppingCart,
        permission: "inventory:dashboard:read",
        requiredModule: "inventory",
      },
      {
        key: "suppliers",
        label: "Suppliers",
        icon: Package,
        permission: "inventory:supplier:read",
        requiredModule: "inventory",
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        key: "finance",
        label: "Finance",
        icon: Wallet,
        permission: "finance:dashboard:read",
        requiredModule: "finance",
      },
      {
        key: "hr",
        label: "Human Resources",
        icon: UserCog,
        permission: "hr:staff:read",
        requiredModule: "hr",
      },
      { key: "reports", label: "Reports", icon: FileBarChart, permission: "reports:read" },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        key: "staff",
        label: "Staff accounts",
        icon: Users,
        permission: "users:read",
      },
      { key: "settings", label: "Settings", icon: Settings, permission: "settings:read" },
      {
        key: "roles",
        label: "Roles & Permissions",
        icon: Shield,
        permission: "roles:read",
      },
      {
        key: "activity-log",
        label: "Activity Log",
        icon: History,
        permission: "audit:read",
      },
    ],
  },
];

export function AppShell({
  children,
  enabledModules,
  permissions,
}: {
  children: React.ReactNode;
  enabledModules: string[];
  permissions: string[];
}) {
  const { mobileSidebarOpen, setMobileSidebar, currentPage } = useAppStore();
  const urlSynced = useRef(false);
  // Initialize theme on mount
  useTheme();

  useEffect(() => {
    const page = pageFromPath(window.location.pathname);
    if (page && page !== useAppStore.getState().currentPage) {
      useAppStore.getState().setPage(page);
    }
    urlSynced.current = true;
  }, []);

  useEffect(() => {
    if (!urlSynced.current) return;
    const page = useAppStore.getState().currentPage;
    const target = pagePath(page);
    if (window.location.pathname !== target) {
      window.history.pushState({ page }, "", target);
    }
  }, [currentPage]);

  useEffect(() => {
    const onPopState = () => {
      const page = pageFromPath(window.location.pathname);
      if (page) useAppStore.getState().setPage(page);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return (
    <div className="h-screen overflow-hidden flex bg-background">
      {/* Desktop Sidebar */}
      <DesktopSidebar enabledModules={enabledModules} permissions={permissions} />

      {/* Global Modal Host */}
      <ModalHost />

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <MobileSidebar
            enabledModules={enabledModules}
            permissions={permissions}
            onClose={() => setMobileSidebar(false)}
          />
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="min-w-0 flex-1 h-screen flex flex-col overflow-hidden">
        <TopBar enabledModules={enabledModules} permissions={permissions} />
        <main className="min-h-0 flex-1 overflow-y-auto bg-background">
          <div className="max-w-[1600px] w-full mx-auto p-4 md:p-6 lg:p-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentPage}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}

function canAccessNavItem(
  item: NavItem,
  permissions: string[],
  enabledModules: string[],
): boolean {
  return (
    (!item.permission || permissionSatisfied(permissions, item.permission)) &&
    (!item.requiredModule || enabledModules.includes(item.requiredModule))
  );
}

function filterNavGroups(
  groups: NavGroup[],
  permissions: string[],
  enabledModules: string[],
): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessNavItem(item, permissions, enabledModules)),
    }))
    .filter((group) => group.items.length > 0);
}

function DesktopSidebar({
  enabledModules,
  permissions,
}: {
  enabledModules: string[];
  permissions: string[];
}) {
  const { sidebarCollapsed, toggleSidebar, currentPage, setPage } = useAppStore();
  const filteredGroups = useMemo(
    () => filterNavGroups(NAV_GROUPS, permissions, enabledModules),
    [permissions, enabledModules],
  );
  return (
    <aside
      className={cn(
        "hidden md:flex h-screen flex-col bg-sidebar text-sidebar-foreground transition-all duration-300 ease-out shrink-0 border-r border-sidebar-border",
        sidebarCollapsed ? "w-[76px]" : "w-[260px]",
      )}
    >
      {/* Logo / Brand */}
      <div className={cn("h-16 flex items-center border-b border-sidebar-border shrink-0", sidebarCollapsed ? "justify-center px-2" : "gap-2.5 px-5")}>
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shrink-0 shadow-blue-glow">
          <Stethoscope className="h-5 w-5 text-white" />
        </div>
        {!sidebarCollapsed && (
          <div className="animate-fade-in">
            <p className="font-bold text-foreground tracking-tight leading-none">MediCore</p>
            <p className="text-[10px] text-muted-foreground mt-0.5 uppercase tracking-wider">Hospital OS</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 min-h-0 overflow-y-auto py-4 px-3 space-y-6 sidebar-scroll">
        {filteredGroups.map((group) => {
          const items = group.items;
          if (items.length === 0) return null;
          return (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <p className="px-3 text-[10px] uppercase tracking-[0.12em] text-sidebar-foreground/40 font-semibold mb-2">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => (
                  <NavButton
                    key={item.key}
                    item={item}
                    active={currentPage === item.key}
                    collapsed={sidebarCollapsed}
                    onClick={() => setPage(item.key)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={toggleSidebar}
        className="h-10 shrink-0 border-t border-sidebar-border flex items-center justify-center text-sidebar-foreground/60 hover:text-white hover:bg-sidebar-accent transition-colors"
      >
        <ChevronsLeft className={cn("h-4 w-4 transition-transform", sidebarCollapsed && "rotate-180")} />
      </button>
    </aside>
  );
}

function NavButton({
  item,
  active,
  collapsed,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  const isBadgeNum = typeof item.badge === "number";
  const isBadgeStr = typeof item.badge === "string";

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => prefetchModuleChunk(item.key)}
      onFocus={() => prefetchModuleChunk(item.key)}
      title={collapsed ? item.label : undefined}
      className={cn(
        "w-full group relative flex items-center gap-3 rounded-lg text-sm transition-all duration-150",
        collapsed ? "justify-center px-0 py-2.5" : "px-3 py-2",
        active
          ? "bg-brand-600 text-white shadow-blue-glow"
          : "text-sidebar-foreground hover:text-brand-700 hover:bg-brand-50",
      )}
    >
      {/* Active indicator bar */}
      {active && !collapsed && (
        <motion.div
          layoutId="activeNavIndicator"
          className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-brand-600"
        />
      )}
      <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-white" : "text-muted-foreground group-hover:text-brand-600")} />
      {!collapsed && (
        <>
          <span className={cn("flex-1 text-left truncate font-medium", !active && "text-foreground/80")}>{item.label}</span>
          {item.badge && (
            <span
              className={cn(
                "text-[10px] font-semibold px-1.5 py-0.5 rounded-md min-w-[18px] text-center",
                active
                  ? "bg-white/25 text-white"
                  : item.badge === "!"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-brand-100 text-brand-700",
              )}
            >
              {item.badge}
            </span>
          )}
        </>
      )}
      {collapsed && item.badge && (
        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-brand-500" />
      )}
    </button>
  );
}

function MobileSidebar({
  enabledModules,
  permissions,
  onClose,
}: {
  enabledModules: string[];
  permissions: string[];
  onClose: () => void;
}) {
  const { currentPage, setPage } = useAppStore();
  const filteredGroups = useMemo(
    () => filterNavGroups(NAV_GROUPS, permissions, enabledModules),
    [permissions, enabledModules],
  );
  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden"
        onClick={onClose}
      />
      <motion.aside
        initial={{ x: "-100%" }}
        animate={{ x: 0 }}
        exit={{ x: "-100%" }}
        transition={{ type: "spring", damping: 26, stiffness: 240 }}
        className="fixed left-0 top-0 bottom-0 z-50 w-[280px] bg-sidebar text-sidebar-foreground flex flex-col md:hidden"
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-blue-glow">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-foreground leading-none">MediCore</p>
              <p className="text-[10px] text-muted-foreground mt-0.5 uppercase tracking-wider">Hospital OS</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-accent text-muted-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
          {filteredGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-2">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentPage === item.key;
                  return (
                    <button
                      key={item.key}
                      onClick={() => {
                        setPage(item.key);
                        onClose();
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors",
                        active
                          ? "bg-brand-600 text-white shadow-blue-glow"
                          : "text-foreground/80 hover:bg-brand-50 hover:text-brand-700",
                      )}
                    >
                      <Icon className={cn("h-[18px] w-[18px]", active ? "text-white" : "text-muted-foreground")} />
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span className={cn(
                          "text-[10px] font-semibold px-1.5 py-0.5 rounded-md",
                          active ? "bg-white/25 text-white" : "bg-brand-100 text-brand-700",
                        )}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </motion.aside>
    </>
  );
}

function TopBar({
  enabledModules,
  permissions,
}: {
  enabledModules: string[];
  permissions: string[];
}) {
  const { user, logout, setMobileSidebar, setPage, commandOpen, setCommandOpen, pushToast } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const handleSignOut = () => {
    logout();
    void signOutAction();
  };

  // Cmd-K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [commandOpen, setCommandOpen]);

  const { notificationsRead, markAllNotificationsRead } = useAppStore();
  const [notifications, setNotifications] = useState<NotificationFeedItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await getNotificationFeedAction();
      if (!active) return;
      if (result.ok) {
        setNotifications(result.notifications);
        setNotificationsError(null);
      } else {
        setNotificationsError(result.error);
      }
      setNotificationsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const unread = useMemo(
    () => notifications.filter((n) => !notificationsRead.has(n.id) && !notificationsRead.has("all")).length,
    [notifications, notificationsRead],
  );

  const initials = user?.name
    ?.split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "U";

  const roleLabel =
    user?.roleLabel ??
    (user?.role ? (ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role) : "User");

  return (
    <header className="h-16 shrink-0 bg-card/80 backdrop-blur-xl border-b border-border z-30 flex items-center gap-3 px-4 md:px-6">
      <button
        className="md:hidden p-2 rounded-lg hover:bg-accent text-muted-foreground"
        onClick={() => setMobileSidebar(true)}
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Search */}
      <div className="flex-1 max-w-xl">
        <button
          onClick={() => setCommandOpen(true)}
          className="w-full flex items-center gap-2.5 px-3 h-9 rounded-lg bg-muted/60 hover:bg-muted border border-transparent hover:border-border transition-colors text-sm text-muted-foreground"
        >
          <Search className="h-4 w-4" />
          <span className="flex-1 text-left">Search pages...</span>
          <kbd className="hidden md:inline-flex items-center gap-0.5 px-1.5 h-5 rounded border border-border bg-background text-[10px] font-mono text-muted-foreground">
            ⌘K
          </kbd>
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {/* Theme toggle */}
        <ThemeToggle />

        {permissionSatisfied(permissions, "reception:appointment:read") ? (
          <button
            onClick={() => setPage("appointments")}
            className="hidden sm:flex p-2 rounded-lg hover:bg-accent text-muted-foreground transition-colors"
            title="Calendar"
          >
            <CalendarDays className="h-[18px] w-[18px]" />
          </button>
        ) : null}

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setNotifOpen((o) => !o)}
            className="relative p-2 rounded-lg hover:bg-accent text-muted-foreground transition-colors"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unread > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 bg-rose-500 text-white text-[10px] font-semibold rounded-full flex items-center justify-center ring-2 ring-card">
                {unread}
              </span>
            )}
          </button>
          <AnimatePresence>
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 mt-2 w-[380px] bg-card rounded-xl shadow-premium border border-border overflow-hidden z-40"
                >
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-sm">Notifications</p>
                      <p className="text-xs text-muted-foreground">{unread} unread</p>
                    </div>
                    {unread > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={markAllNotificationsRead}
                      >
                        Mark all read
                      </Button>
                    )}
                  </div>
                  <div className="max-h-[420px] overflow-y-auto">
                    {notificationsLoading ? (
                      <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                        Loading notifications...
                      </div>
                    ) : notificationsError ? (
                      <div className="px-4 py-8 text-center text-xs text-rose-600">
                        {notificationsError}
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                        No notifications right now.
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const isUnread = !notificationsRead.has(n.id) && !notificationsRead.has("all");
                        const Icon =
                          n.type === "critical" ? AlertCircle :
                          n.type === "warning" ? AlertTriangle :
                          n.type === "success" ? CheckCircle2 :
                          Info;
                        const color =
                          n.type === "critical" ? "text-rose-500 bg-rose-50" :
                          n.type === "warning" ? "text-amber-500 bg-amber-50" :
                          n.type === "success" ? "text-emerald-500 bg-emerald-50" :
                          "text-brand-500 bg-brand-50";
                        return (
                          <button
                            key={n.id}
                            onClick={() => {
                              setPage(n.route as PageKey);
                              setNotifOpen(false);
                            }}
                            className={cn(
                              "w-full text-left px-4 py-3 hover:bg-accent/50 transition-colors border-b border-border/50 flex gap-3 relative",
                              isUnread && "bg-brand-50/40",
                            )}
                          >
                            {isUnread && (
                              <span className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-brand-500" />
                            )}
                            <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", color)}>
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground leading-snug">{n.title}</p>
                              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{n.message}</p>
                              <p className="text-[10px] text-muted-foreground/70 mt-1">{relativeTime(n.createdAt)}</p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        <div className="w-px h-6 bg-border mx-1.5" />

        {/* Profile */}
        <div className="relative">
          <button
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2 pl-1.5 pr-2 py-1.5 rounded-lg hover:bg-accent transition-colors"
          >
            <Avatar className="h-8 w-8 ring-2 ring-background">
              <AvatarFallback className="bg-gradient-to-br from-brand-500 to-brand-700 text-white text-xs font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-semibold leading-tight">{user?.name}</p>
              <p className="text-[10px] text-muted-foreground leading-tight">{roleLabel}</p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <AnimatePresence>
            {profileOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 mt-2 w-64 bg-card rounded-xl shadow-premium border border-border overflow-hidden z-40"
                >
                  <div className="p-4 border-b border-border">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-gradient-to-br from-brand-500 to-brand-700 text-white text-sm font-semibold">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{user?.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5">
                      <Badge variant="secondary" className="text-[10px] font-medium bg-brand-50 text-brand-700 hover:bg-brand-100">
                        {roleLabel}
                      </Badge>
                      {user?.department && (
                        <Badge variant="outline" className="text-[10px]">
                          {user.department}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="p-1.5">
                    <ProfileMenuItem icon={Settings} label="Account settings" onClick={() => { setPage("settings"); setProfileOpen(false); }} />
                    <ProfileMenuItem icon={CircleDot} label="Status: Available" onClick={() => pushToast({ title: "Status (demo)", description: "Status would update here", variant: "info" })} />
                    <ProfileMenuItem icon={LogOut} label="Sign out" danger onClick={handleSignOut} />
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>

      <CommandPalette enabledModules={enabledModules} permissions={permissions} />
    </header>
  );
}

function ProfileMenuItem({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm hover:bg-accent transition-colors",
        danger ? "text-rose-600 hover:bg-rose-50" : "text-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

function CommandPalette({
  enabledModules,
  permissions,
}: {
  enabledModules: string[];
  permissions: string[];
}) {
  const { commandOpen, setCommandOpen, setPage } = useAppStore();
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const all = NAV_GROUPS.flatMap((g) => g.items).filter((item) =>
      canAccessNavItem(item, permissions, enabledModules),
    );
    if (!query) return all;
    return all.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));
  }, [query, permissions, enabledModules]);

  const closePalette = () => {
    setCommandOpen(false);
    setQuery("");
  };

  return (
    <AnimatePresence>
      {commandOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
            onClick={closePalette}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18 }}
            className="fixed top-[12%] left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-xl"
          >
            <div className="bg-card rounded-2xl shadow-premium border border-border overflow-hidden">
              <div className="flex items-center gap-3 px-4 h-14 border-b border-border">
                <Search className="h-5 w-5 text-muted-foreground" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search anything..."
                  className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
                />
                <kbd className="text-[10px] font-mono text-muted-foreground px-1.5 py-0.5 border border-border rounded">ESC</kbd>
              </div>
              <div className="max-h-[360px] overflow-y-auto p-2">
                <p className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Navigation
                </p>
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      onClick={() => {
                        setPage(item.key);
                        closePalette();
                      }}
                      className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-accent transition-colors text-left"
                    >
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <span className="flex-1 text-sm">{item.label}</span>
                      <Command className="h-3 w-3 text-muted-foreground/60" />
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffMinutes = Math.round((Date.now() - date.getTime()) / 60_000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// ============================================================================
// Theme toggle button: light / dark
// ============================================================================
function ThemeToggle() {
  const { prefs, update } = useTheme();
  const isDark = prefs.mode === "dark";
  return (
    <button
      onClick={() => update({ mode: isDark ? "light" : "dark" })}
      className="p-2 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
    >
      {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}
