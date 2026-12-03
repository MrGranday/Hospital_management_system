"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Clock,
  Download,
  Filter,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KpiCard } from "@/components/shared/ui-bits";
import { exportToCsv } from "@/lib/print";
import type { ActivityCategory } from "@/store/app-store";
import {
  getActivityLogAction,
  type ActivityLogEvent,
} from "@/features/audit-log/actions";

const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  auth: "Authentication",
  patient: "Patient",
  appointment: "Appointment",
  pharmacy: "Pharmacy",
  inventory: "Inventory",
  purchase: "Purchase Order",
  purchase_return: "Purchase Return",
  supplier: "Supplier",
  lab: "Laboratory",
  radiology: "Radiology",
  billing: "Billing",
  payment: "Payment",
  user: "User",
  role: "Role",
  permission: "Permission",
  system: "System",
  blood_bank: "Blood Bank",
  nursing: "Nursing",
  ipd: "Inpatient",
  emr: "Medical Records",
  settings: "Settings",
  finance: "Finance",
  clinical: "Clinical",
  hr: "Human Resources",
  opd: "OPD",
};

const CATEGORY_COLOR: Record<ActivityCategory, string> = {
  auth: "bg-violet-100 text-violet-700",
  patient: "bg-blue-100 text-blue-700",
  appointment: "bg-cyan-100 text-cyan-700",
  pharmacy: "bg-emerald-100 text-emerald-700",
  inventory: "bg-amber-100 text-amber-700",
  purchase: "bg-indigo-100 text-indigo-700",
  purchase_return: "bg-rose-100 text-rose-700",
  supplier: "bg-teal-100 text-teal-700",
  lab: "bg-pink-100 text-pink-700",
  radiology: "bg-purple-100 text-purple-700",
  billing: "bg-yellow-100 text-yellow-700",
  payment: "bg-green-100 text-green-700",
  user: "bg-slate-100 text-slate-700",
  role: "bg-orange-100 text-orange-700",
  permission: "bg-red-100 text-red-700",
  system: "bg-gray-100 text-gray-700",
  blood_bank: "bg-red-100 text-red-700",
  nursing: "bg-teal-100 text-teal-700",
  ipd: "bg-blue-100 text-blue-700",
  emr: "bg-indigo-100 text-indigo-700",
  settings: "bg-slate-100 text-slate-700",
  finance: "bg-emerald-100 text-emerald-700",
  clinical: "bg-sky-100 text-sky-700",
  hr: "bg-lime-100 text-lime-700",
  opd: "bg-cyan-100 text-cyan-700",
};

const ACTION_COLOR: Record<string, string> = {
  INSERT: "border-emerald-200 bg-emerald-50 text-emerald-700",
  UPDATE: "border-amber-200 bg-amber-50 text-amber-700",
  DELETE: "border-rose-200 bg-rose-50 text-rose-700",
  READ: "border-slate-200 bg-slate-50 text-slate-700",
};

export default function ActivityLog() {
  const [events, setEvents] = useState<ActivityLogEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [userFilter, setUserFilter] = useState<string>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await getActivityLogAction();
    if ("error" in result) {
      setError(result.error);
    } else {
      setEvents(result.events);
      setTotal(result.total);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getActivityLogAction().then((result) => {
      if (!active) return;
      if ("error" in result) {
        setError(result.error);
      } else {
        setEvents(result.events);
        setTotal(result.total);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const users = useMemo(() => {
    const set = new Set<string>();
    events.forEach((event) => set.add(event.user));
    return Array.from(set).sort();
  }, [events]);

  const filtered = useMemo(() => {
    return events.filter((event) => {
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        event.action.toLowerCase().includes(query) ||
        event.details.toLowerCase().includes(query) ||
        event.user.toLowerCase().includes(query) ||
        event.tableName.toLowerCase().includes(query);
      const matchesCategory = catFilter === "all" || event.category === catFilter;
      const matchesAction = actionFilter === "all" || event.actionCode === actionFilter;
      const matchesUser = userFilter === "all" || event.user === userFilter;
      return matchesSearch && matchesCategory && matchesAction && matchesUser;
    });
  }, [events, search, catFilter, actionFilter, userFilter]);

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return {
      total,
      today: events.filter((event) => event.timestamp.startsWith(today)).length,
      categories: new Set(events.map((event) => event.category)).size,
      tables: new Set(events.map((event) => event.tableName)).size,
    };
  }, [events, total]);

  const handleExport = () => {
    const rows = filtered.map((event) => ({
      timestamp: event.timestamp,
      user: event.user,
      role: event.role,
      action: event.action,
      change: event.actionCode,
      category: CATEGORY_LABELS[event.category],
      table: event.tableName,
      recordId: event.targetRecordId,
      details: event.details,
    }));
    exportToCsv("activity-log.csv", rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-medium text-brand-600 uppercase tracking-wider">Audit Trail</span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Activity Log</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live audit events from this hospital. Records are append-only.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9" onClick={handleExport} disabled={loading || filtered.length === 0}>
            <Download className="h-4 w-4 mr-1.5" /> Export
          </Button>
          <Button variant="outline" size="sm" className="h-9" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Total Events" value={stats.total} icon={Activity} accent="brand" delay={0} />
        <KpiCard label="Today" value={stats.today} icon={Clock} accent="emerald" delay={0.05} />
        <KpiCard label="Categories" value={stats.categories} icon={Filter} accent="violet" delay={0.1} sub="distinct modules" />
        <KpiCard label="Tables" value={stats.tables} icon={History} accent="amber" delay={0.15} sub="audited record types" />
      </div>

      <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col md:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search actions, users, tables, or details..." value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9 h-9" />
          </div>
          <Select value={catFilter} onValueChange={setCatFilter}>
            <SelectTrigger className="h-9 w-[180px]"><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {Object.entries(CATEGORY_LABELS).map(([key, value]) => <SelectItem key={key} value={key}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="h-9 w-[140px]"><SelectValue placeholder="Change" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All changes</SelectItem>
              <SelectItem value="INSERT">Created</SelectItem>
              <SelectItem value="UPDATE">Updated</SelectItem>
              <SelectItem value="DELETE">Deleted</SelectItem>
            </SelectContent>
          </Select>
          <Select value={userFilter} onValueChange={setUserFilter}>
            <SelectTrigger className="h-9 w-[200px]"><SelectValue placeholder="User" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All users</SelectItem>
              {users.map((user) => <SelectItem key={user} value={user}>{user}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-x-auto max-h-[calc(100vh-380px)] overflow-y-auto">
          <table className="w-full">
            <thead className="bg-accent/30 border-b border-border sticky top-0 z-10">
              <tr>
                <Th>Time</Th><Th>User</Th><Th>Action</Th><Th>Category</Th>
                <Th>Table</Th><Th>Details</Th><Th>Change</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((event, index) => (
                <motion.tr
                  key={event.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.15, delay: Math.min(index * 0.005, 0.3) }}
                  className="border-b border-border/50 hover:bg-accent/30 transition-colors"
                >
                  <Td>
                    <div className="flex flex-col">
                      <span className="text-xs text-muted-foreground tabular-nums">{new Date(event.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      <span className="text-[10px] text-muted-foreground tabular-nums">{new Date(event.timestamp).toLocaleDateString([], { month: "short", day: "2-digit" })}</span>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[10px] font-semibold">
                        {event.user.split(" ").map((word) => word[0]).slice(0, 2).join("").toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-medium">{event.user}</p>
                        <p className="text-[10px] text-muted-foreground">{event.role}</p>
                      </div>
                    </div>
                  </Td>
                  <Td><span className="text-sm font-medium">{event.action}</span></Td>
                  <Td>
                    <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold ${CATEGORY_COLOR[event.category]}`}>
                      {CATEGORY_LABELS[event.category]}
                    </span>
                  </Td>
                  <Td><span className="text-xs text-muted-foreground font-mono">{event.module}</span></Td>
                  <Td>
                    <span className="text-xs text-muted-foreground line-clamp-2">{event.details}</span>
                    {event.targetRecordId ? (
                      <span className="block text-[10px] text-muted-foreground/70 font-mono truncate max-w-[180px]">{event.targetRecordId}</span>
                    ) : null}
                  </Td>
                  <Td>
                    <Badge variant="outline" className={`text-[10px] font-semibold ${ACTION_COLOR[event.actionCode] ?? ACTION_COLOR.READ}`}>
                      {event.actionCode.charAt(0) + event.actionCode.slice(1).toLowerCase()}
                    </Badge>
                  </Td>
                </motion.tr>
              ))}
              {loading && (
                <tr>
                  <td colSpan={7} className="p-3">
                    <ModuleSkeleton kind="activity-log" contentOnly />
                  </td>
                </tr>
              )}
              {!loading && error && (
                <tr>
                  <td colSpan={7} className="text-center py-12">
                    <p className="text-sm font-medium text-rose-600">{error}</p>
                    <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
                      Try again
                    </Button>
                  </td>
                </tr>
              )}
              {!loading && !error && filtered.length === 0 && (
                <tr><td colSpan={7} className="text-center py-12 text-sm text-muted-foreground">No activity log entries match your filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border px-4 py-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>Showing {filtered.length} of {total} events{total > events.length ? " (latest 100 loaded)" : ""}</span>
          <span className="flex items-center gap-1"><History className="h-3 w-3" /> Records are append-only</span>
        </div>
      </Card>
    </div>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return <th className={`text-left px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground ${className || ""}`}>{children}</th>;
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3 ${className || ""}`}>{children}</td>;
}
