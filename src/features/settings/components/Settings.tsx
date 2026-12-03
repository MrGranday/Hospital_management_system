"use client";

import { useCallback, useEffect, useMemo, useState, type ElementType, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  Globe,
  KeyRound,
  Lock,
  Moon,
  Palette,
  Save,
  Search,
  Settings as SettingsIcon,
  Shield,
  Sun,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ColorAvatar, StatusPill } from "@/components/shared/ui-bits";
import {
  getSettingsSnapshotAction,
  updateHospitalProfileAction,
  updateNotificationPreferencesAction,
} from "@/features/settings/actions";
import type { HospitalProfileInput } from "@/features/settings/schema";
import type {
  NotificationPreferences,
  SettingsSnapshot,
  SettingsUser,
} from "@/features/settings/settings-types";
import { useTheme } from "@/lib/theme";
import { useAppStore } from "@/store/app-store";

const TABS = [
  { key: "users", label: "Users & Roles", icon: Users },
  { key: "security", label: "Security", icon: Shield },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "appearance", label: "Appearance", icon: Palette },
  { key: "hospital", label: "Hospital Profile", icon: Building2 },
  { key: "system", label: "System", icon: Database },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const CURRENCIES = ["AFN", "USD", "EUR", "GBP", "PKR", "INR", "AED", "SAR"];

const NOTIFICATION_ITEMS: Array<{
  key: keyof NotificationPreferences;
  title: string;
  description: string;
}> = [
  {
    key: "criticalPatientAlerts",
    title: "Critical Patient Alerts",
    description: "Immediate in-app alerts for critical lab values and conditions",
  },
  {
    key: "lowStockWarnings",
    title: "Low Stock Warnings",
    description: "Alert when inventory drops below the reorder level",
  },
  {
    key: "newAppointments",
    title: "New Appointment Bookings",
    description: "Notify on new patient appointments",
  },
  {
    key: "paymentReceipts",
    title: "Payment Receipts",
    description: "Confirm successful payments",
  },
  {
    key: "labResultsReady",
    title: "Lab Results Ready",
    description: "Notify when lab results are verified",
  },
  {
    key: "staffScheduleChanges",
    title: "Staff Schedule Changes",
    description: "Alert on shift modifications",
  },
];

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function Settings() {
  const [snapshot, setSnapshot] = useState<SettingsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>("users");
  const [search, setSearch] = useState("");
  const { pushToast, setPage } = useAppStore();

  useEffect(() => {
    let active = true;
    getSettingsSnapshotAction()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setSnapshot(result.snapshot);
          setLoadError("");
        } else {
          setSnapshot(null);
          setLoadError(result.error);
        }
      })
      .catch(() => {
        if (!active) return;
        setSnapshot(null);
        setLoadError("Could not load settings. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const reload = useCallback(() => {
    setLoading(true);
    setRefreshKey((value) => value + 1);
  }, []);

  const filteredUsers = useMemo(() => {
    const rows = snapshot?.users ?? [];
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(
      (user) =>
        user.name.toLowerCase().includes(query) ||
        (user.username ?? "").toLowerCase().includes(query) ||
        user.roleName.toLowerCase().includes(query),
    );
  }, [snapshot, search]);

  if (loading && !snapshot) {
    return <ModuleSkeleton kind="settings" />;
  }

  if (loadError || !snapshot) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm text-muted-foreground">
          {loadError || "Settings are unavailable."}
        </p>
        <Button className="mt-4" variant="outline" onClick={reload}>
          Try again
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
            System Configuration
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage users, security, appearance, and hospital preferences
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-3 border-border/60 shadow-soft rounded-xl p-2 h-fit">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.key
                  ? "bg-brand-50 text-brand-700"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </Card>

        <div className="lg:col-span-9">
          <Card className="border-border/60 shadow-soft rounded-xl p-5">
            {activeTab === "users" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="font-semibold text-foreground">Users & Roles</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {snapshot.users.length} users ·{" "}
                      {snapshot.users.filter((user) => user.isActive).length} active
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search users..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="pl-9 h-9 w-64"
                      />
                    </div>
                    <Button
                      size="sm"
                      className="h-9 bg-brand-600 hover:bg-brand-700 shadow-blue-glow"
                      onClick={() => setPage("roles")}
                    >
                      <Users className="h-4 w-4 mr-1.5" /> Manage Roles
                    </Button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-accent/30 border-b border-border">
                      <tr>
                        <Th>User</Th>
                        <Th>Username</Th>
                        <Th>Role</Th>
                        <Th>Password</Th>
                        <Th>Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((user, index) => (
                        <UserRow key={user.userId} user={user} index={index} />
                      ))}
                    </tbody>
                  </table>
                  {filteredUsers.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      No users match this search.
                    </p>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  For full user management and the permission matrix, visit the{" "}
                  <button
                    onClick={() => setPage("roles")}
                    className="text-brand-600 hover:underline"
                  >
                    Roles & Permissions
                  </button>{" "}
                  page.
                </p>
              </div>
            )}

            {activeTab === "security" && <SecurityTab snapshot={snapshot} />}

            {activeTab === "notifications" && (
              <NotificationsTab
                snapshot={snapshot}
                onSaved={() => {
                  pushToast({ title: "Notification preferences saved", variant: "success" });
                  reload();
                }}
                onError={(message) => pushToast({ title: message, variant: "danger" })}
              />
            )}

            {activeTab === "appearance" && <AppearanceTab />}

            {activeTab === "hospital" && (
              <HospitalTab
                snapshot={snapshot}
                onSaved={() => {
                  pushToast({ title: "Hospital profile saved", variant: "success" });
                  reload();
                }}
                onError={(message) => pushToast({ title: message, variant: "danger" })}
              />
            )}

            {activeTab === "system" && <SystemTab snapshot={snapshot} onNavigate={setPage} />}
          </Card>
        </div>
      </div>
    </div>
  );
}

function UserRow({ user, index }: { user: SettingsUser; index: number }) {
  return (
    <motion.tr
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, delay: index * 0.03 }}
      className="border-b border-border/50 hover:bg-accent/30 transition-colors"
    >
      <Td>
        <div className="flex items-center gap-3">
          <ColorAvatar name={user.name} color="oklch(0.535 0.195 245)" size="sm" />
          <div>
            <p className="text-sm font-medium">{user.name}</p>
            <p className="text-[11px] text-muted-foreground">
              Joined {formatDate(user.createdAt)}
            </p>
          </div>
        </div>
      </Td>
      <Td>
        <span className="text-xs text-muted-foreground">{user.username ?? "-"}</span>
      </Td>
      <Td>
        <Badge variant="outline" className="text-[10px]">
          {user.roleName}
        </Badge>
      </Td>
      <Td>
        {user.mustChangePassword ? (
          <span className="flex items-center gap-1 text-xs text-amber-600">
            <KeyRound className="h-3.5 w-3.5" /> Change required
          </span>
        ) : (
          <span className="flex items-center gap-1 text-xs text-emerald-600">
            <CheckCircle2 className="h-3.5 w-3.5" /> Set
          </span>
        )}
      </Td>
      <Td>
        <StatusPill status={user.isActive ? "success" : "danger"}>
          {user.isActive ? "Active" : "Suspended"}
        </StatusPill>
      </Td>
    </motion.tr>
  );
}

function SecurityTab({ snapshot }: { snapshot: SettingsSnapshot }) {
  const security = snapshot.security;
  const rows: Array<{ icon: ElementType; title: string; description: string; value: string }> = [
    {
      icon: Shield,
      title: "Your role",
      description: "Role assigned to this account",
      value: security.roleName,
    },
    {
      icon: KeyRound,
      title: "Two-factor authentication",
      description: security.mfaRequired
        ? "Required for your role"
        : "Optional for your role",
      value: security.mfaEnrolled
        ? `Enrolled (${security.verifiedFactors} factor${security.verifiedFactors === 1 ? "" : "s"})`
        : "Not enrolled",
    },
    {
      icon: Lock,
      title: "Password",
      description: "Password change state",
      value: security.mustChangePassword ? "Change required" : "Up to date",
    },
    {
      icon: Users,
      title: "Granted permissions",
      description: "Server-enforced permissions for this account",
      value: `${security.permissionCount} permissions`,
    },
    {
      icon: Database,
      title: "Audit logging",
      description: "Every write to PHI, money, stock and users is audited",
      value: "Always on",
    },
    {
      icon: Globe,
      title: "Session management",
      description: "Sessions are issued and revoked by Supabase Auth",
      value: "Managed",
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-foreground">Security</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Account security is enforced by the platform and cannot be weakened here
        </p>
      </div>
      {rows.map((row) => (
        <div
          key={row.title}
          className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-card"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
              <row.icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{row.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{row.description}</p>
            </div>
          </div>
          <Badge variant="outline" className="text-xs whitespace-nowrap">
            {row.value}
          </Badge>
        </div>
      ))}
      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
        <p className="text-xs text-emerald-800">
          <Shield className="h-3.5 w-3.5 inline mr-1" />
          Permissions are enforced on the server, in row-level security, and recorded in
          the audit log.
        </p>
      </div>
    </div>
  );
}

function NotificationsTab({
  snapshot,
  onSaved,
  onError,
}: {
  snapshot: SettingsSnapshot;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [local, setLocal] = useState<NotificationPreferences | null>(null);
  const [saving, setSaving] = useState(false);
  const values = local ?? snapshot.notifications;

  const save = async () => {
    setSaving(true);
    const result = await updateNotificationPreferencesAction(values);
    setSaving(false);
    if (result.ok) {
      setLocal(null);
      onSaved();
    } else {
      onError(result.error);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-foreground">Notification Preferences</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Choose which in-app alerts this hospital receives. The product sends no email,
          SMS, or push messages.
        </p>
      </div>
      {NOTIFICATION_ITEMS.map((item) => (
        <div
          key={item.key}
          className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-card"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{item.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
            </div>
          </div>
          <Switch
            checked={values[item.key]}
            disabled={!snapshot.capabilities.canUpdate}
            onCheckedChange={(checked) =>
              setLocal({ ...values, [item.key]: checked })
            }
          />
        </div>
      ))}
      {snapshot.capabilities.canUpdate ? (
        <div className="flex justify-end">
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            disabled={saving || local === null}
            onClick={save}
          >
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? "Saving..." : "Save Preferences"}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          You can view these preferences but not change them.
        </p>
      )}
    </div>
  );
}

function AppearanceTab() {
  const { prefs, update } = useTheme();
  const options = [
    { mode: "light", label: "Light", icon: Sun },
    { mode: "dark", label: "Dark", icon: Moon },
  ] as const;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-foreground">Appearance</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Choose a light or dark theme. The setting is stored in this browser.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 max-w-md">
        {options.map((option) => {
          const isActive = prefs.mode === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              aria-pressed={isActive}
              onClick={() => update({ mode: option.mode })}
              className={`p-4 rounded-lg border text-left ${
                isActive ? "border-brand-500 bg-brand-50" : "border-border hover:border-brand-300"
              }`}
            >
              <option.icon className="h-5 w-5 mb-2 text-brand-600" />
              <p className="text-sm font-medium">{option.label}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HospitalTab({
  snapshot,
  onSaved,
  onError,
}: {
  snapshot: SettingsSnapshot;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [local, setLocal] = useState<HospitalProfileInput | null>(null);
  const [saving, setSaving] = useState(false);
  const form: HospitalProfileInput =
    local ?? {
      name: snapshot.hospital.name,
      address: snapshot.hospital.address ?? "",
      phone: snapshot.hospital.phone ?? "",
      country: snapshot.hospital.country ?? "",
      timezone: snapshot.hospital.timezone,
      currency: snapshot.hospital.currency,
      taxRate: snapshot.hospital.taxRate,
    };

  const setField = <K extends keyof HospitalProfileInput>(
    key: K,
    value: HospitalProfileInput[K],
  ) => setLocal({ ...form, [key]: value });

  const save = async () => {
    setSaving(true);
    const result = await updateHospitalProfileAction(form);
    setSaving(false);
    if (result.ok) {
      setLocal(null);
      onSaved();
    } else {
      onError(result.error);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-semibold text-foreground">Hospital Profile</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Information shown on invoices, prescriptions, and reports
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            Code: {snapshot.hospital.code}
          </Badge>
          <StatusPill status={snapshot.hospital.status === "active" ? "success" : "neutral"}>
            {snapshot.hospital.status}
          </StatusPill>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label className="text-xs uppercase text-muted-foreground">Hospital Name</Label>
          <Input
            id="hospital-name"
            value={form.name}
            onChange={(event) => setField("name", event.target.value)}
            className="h-9 mt-1"
          />
        </div>
        <div className="col-span-2">
          <Label className="text-xs uppercase text-muted-foreground">Address</Label>
          <Textarea
            id="hospital-address"
            value={form.address}
            onChange={(event) => setField("address", event.target.value)}
            rows={2}
            className="mt-1"
          />
        </div>
        <div>
          <Label className="text-xs uppercase text-muted-foreground">Phone</Label>
          <Input
            id="hospital-phone"
            value={form.phone}
            onChange={(event) => setField("phone", event.target.value)}
            className="h-9 mt-1"
          />
        </div>
        <div>
          <Label className="text-xs uppercase text-muted-foreground">Country</Label>
          <Input
            id="hospital-country"
            value={form.country}
            onChange={(event) => setField("country", event.target.value)}
            className="h-9 mt-1"
          />
        </div>
        <div>
          <Label className="text-xs uppercase text-muted-foreground">Currency</Label>
          <Select
            value={form.currency}
            onValueChange={(value) => setField("currency", value)}
          >
            <SelectTrigger id="hospital-currency" className="h-9 mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((currency) => (
                <SelectItem key={currency} value={currency}>
                  {currency}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs uppercase text-muted-foreground">Timezone</Label>
          <Input
            id="hospital-timezone"
            value={form.timezone}
            onChange={(event) => setField("timezone", event.target.value)}
            className="h-9 mt-1"
          />
        </div>
        <div>
          <Label className="text-xs uppercase text-muted-foreground">Tax Rate (%)</Label>
          <Input
            id="hospital-tax-rate"
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={form.taxRate}
            onChange={(event) => setField("taxRate", Number(event.target.value))}
            className="h-9 mt-1"
          />
        </div>
      </div>
      {snapshot.capabilities.canUpdate ? (
        <div className="flex justify-end">
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            disabled={saving || local === null}
            onClick={save}
          >
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          You can view the hospital profile but not change it.
        </p>
      )}
    </div>
  );
}

function SystemTab({
  snapshot,
  onNavigate,
}: {
  snapshot: SettingsSnapshot;
  onNavigate: (page: "activity-log" | "roles") => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-foreground">System Information</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Build, module, and account details for this hospital
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <SystemInfoCard label="System Version" value={`MediCore v${snapshot.system.version}`} icon={SettingsIcon} />
        <SystemInfoCard label="Data Storage" value="Supabase Postgres" icon={Database} />
        <SystemInfoCard
          label="Modules Enabled"
          value={`${snapshot.system.enabledModuleCount} of ${snapshot.system.moduleCount}`}
          icon={Shield}
        />
        <SystemInfoCard
          label="Accounts"
          value={`${snapshot.system.userCount} users · ${snapshot.system.roleCount} roles`}
          icon={Users}
        />
      </div>

      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">
          Modules
        </p>
        <div className="space-y-2">
          {snapshot.system.modules.map((module) => (
            <div
              key={module.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3"
            >
              <div>
                <p className="text-sm font-medium">{module.name}</p>
                <p className="text-xs text-muted-foreground">
                  {module.description || "No description"}
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                {module.enabled ? "Enabled" : module.isDeferred ? "Deferred" : "Disabled"}
              </Badge>
            </div>
          ))}
        </div>
      </div>

      <Card className="p-4 rounded-xl">
        <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">
          Quick Actions
        </p>
        <div className="space-y-2">
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => onNavigate("activity-log")}
          >
            <Database className="h-4 w-4 mr-2" /> View Activity Log
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => onNavigate("roles")}
          >
            <Shield className="h-4 w-4 mr-2" /> Manage Roles & Permissions
          </Button>
        </div>
      </Card>
    </div>
  );
}

function SystemInfoCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: ElementType;
}) {
  return (
    <Card className="border-border/60 shadow-soft rounded-xl p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
          {label}
        </p>
        <p className="text-sm font-semibold mt-0.5">{value}</p>
      </div>
    </Card>
  );
}

function Th({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th
      className={`text-left px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground ${className || ""}`}
    >
      {children}
    </th>
  );
}

function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 ${className || ""}`}>{children}</td>;
}
