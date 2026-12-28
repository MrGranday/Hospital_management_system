import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type SkeletonKind =
  | "appointments"
  | "billing"
  | "dashboard"
  | "emergency"
  | "emr"
  | "finance"
  | "hr"
  | "inventory"
  | "ipd"
  | "lab"
  | "nursing"
  | "opd"
  | "patients"
  | "pharmacy"
  | "radiology"
  | "reports"
  | "settings"
  | "staff"
  | "activity-log";

type SkeletonBody =
  | "calendar"
  | "board"
  | "charts"
  | "list"
  | "settings"
  | "split"
  | "table";

type SkeletonConfig = {
  title: string;
  subtitle: string;
  tabs: string[];
  stats: number;
  body: SkeletonBody;
  columns: number;
};

const CONFIG: Record<SkeletonKind, SkeletonConfig> = {
  appointments: {
    title: "Appointments",
    subtitle: "Schedule, reschedule, and track patient visits",
    tabs: ["Calendar", "Today", "Upcoming", "Completed"],
    stats: 0,
    body: "calendar",
    columns: 0,
  },
  dashboard: {
    title: "Dashboard",
    subtitle: "Live overview of hospital activity and performance",
    tabs: [],
    stats: 4,
    body: "charts",
    columns: 0,
  },
  billing: {
    title: "Billing",
    subtitle: "Track invoices, payments, and outstanding balances",
    tabs: ["All", "Unpaid", "Partial", "Paid", "Overdue"],
    stats: 4,
    body: "table",
    columns: 7,
  },
  emergency: {
    title: "Emergency",
    subtitle: "Triage, treat, and track emergency cases",
    tabs: ["Waiting", "In Treatment", "Observed", "Discharged"],
    stats: 4,
    body: "board",
    columns: 0,
  },
  emr: {
    title: "Electronic Medical Records",
    subtitle: "Review clinical notes, diagnoses, and patient history",
    tabs: ["Notes", "Diagnoses", "Allergies", "Prescriptions"],
    stats: 0,
    body: "split",
    columns: 0,
  },
  finance: {
    title: "Finance",
    subtitle: "Revenue, expenses, and financial performance",
    tabs: ["Overview", "Invoices", "Expenses", "Reports"],
    stats: 4,
    body: "charts",
    columns: 0,
  },
  hr: {
    title: "Human Resources",
    subtitle: "Manage staff, attendance, shifts, and leave",
    tabs: ["Directory", "Attendance", "Shifts", "Leave", "Reports"],
    stats: 4,
    body: "table",
    columns: 6,
  },
  inventory: {
    title: "Inventory & Purchasing",
    subtitle: "Track stock, purchase orders, and suppliers",
    tabs: ["Items", "Orders", "Returns", "Suppliers"],
    stats: 4,
    body: "table",
    columns: 7,
  },
  ipd: {
    title: "Inpatient Department",
    subtitle: "Admissions, bed board, and ward activity",
    tabs: ["Admissions", "Beds", "Wards", "Discharges"],
    stats: 4,
    body: "board",
    columns: 0,
  },
  lab: {
    title: "Laboratory",
    subtitle: "Orders, samples, and diagnostic results",
    tabs: ["All", "Pending", "Collected", "Processing", "Completed"],
    stats: 4,
    body: "list",
    columns: 0,
  },
  nursing: {
    title: "Nursing",
    subtitle: "Tasks, vitals, and patient care handovers",
    tabs: ["Tasks", "Vitals", "Medication", "Handover"],
    stats: 4,
    body: "board",
    columns: 0,
  },
  opd: {
    title: "OPD Queue",
    subtitle: "Outpatient visits, queue, and consultation status",
    tabs: ["Queue", "In Consultation", "Completed"],
    stats: 4,
    body: "list",
    columns: 0,
  },
  patients: {
    title: "Patients",
    subtitle: "Search, register, and manage patient records",
    tabs: ["All", "Active", "Inactive"],
    stats: 4,
    body: "table",
    columns: 8,
  },
  pharmacy: {
    title: "Pharmacy",
    subtitle: "Inventory, prescriptions, and dispensing",
    tabs: ["Inventory", "Prescriptions", "Sales"],
    stats: 4,
    body: "table",
    columns: 6,
  },
  radiology: {
    title: "Radiology",
    subtitle: "Imaging orders, scheduling, and reports",
    tabs: ["All", "Ordered", "Scheduled", "Completed"],
    stats: 4,
    body: "list",
    columns: 0,
  },
  reports: {
    title: "Reports & Analytics",
    subtitle: "Live KPIs, clinical quality and operational insights",
    tabs: ["Overview", "Clinical Quality", "Operational", "Financial", "Workforce"],
    stats: 4,
    body: "charts",
    columns: 0,
  },
  settings: {
    title: "Settings",
    subtitle: "Hospital profile, users, security, and preferences",
    tabs: ["Users & Roles", "Security", "Notifications", "Appearance", "Hospital Profile", "System"],
    stats: 0,
    body: "settings",
    columns: 0,
  },
  staff: {
    title: "Staff Accounts",
    subtitle: "Manage staff access, roles, and account status",
    tabs: [],
    stats: 0,
    body: "table",
    columns: 6,
  },
  "activity-log": {
    title: "Activity Log",
    subtitle: "Audit trail for sensitive actions across the hospital",
    tabs: [],
    stats: 0,
    body: "table",
    columns: 7,
  },
};

function HeaderSkeleton({
  title,
  subtitle,
  tabs,
  action = true,
}: {
  title: string;
  subtitle: string;
  tabs: string[];
  action?: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
          <span className="sr-only">Loading {title}. {subtitle}</span>
        </div>
        {action ? <Skeleton className="h-9 w-32 rounded-lg" /> : null}
      </div>
      {tabs.length > 0 ? (
        <div className="flex flex-wrap gap-2 border-b border-border pb-2">
          {tabs.map((tab) => (
            <Skeleton key={tab} className="h-7 w-24 rounded-lg" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function StatsSkeleton({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-9 rounded-lg" />
          </div>
          <Skeleton className="mt-4 h-7 w-20" />
          <Skeleton className="mt-2 h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

function TableSkeleton({ rows = 7, columns }: { rows?: number; columns: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex gap-4 border-b border-border bg-muted/40 px-4 py-3">
        {Array.from({ length: columns }, (_, index) => (
          <Skeleton key={index} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-4 border-b border-border/60 px-4 py-4 last:border-0">
          <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
          {Array.from({ length: columns - 1 }, (_, index) => (
            <Skeleton key={index} className={cn("h-3 flex-1", index === 0 && "max-w-40")} />
          ))}
        </div>
      ))}
    </div>
  );
}

function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 rounded-xl border border-border bg-card p-4">
          <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <div className="hidden shrink-0 space-y-2 sm:block">
            <Skeleton className="ml-auto h-3 w-20" />
            <Skeleton className="ml-auto h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-8 w-20 shrink-0 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

function ChartsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-3 w-64 max-w-full" />
          <div className="mt-6 flex h-56 items-end gap-2">
            {[45, 70, 40, 85, 55, 75, 60, 90, 50, 65, 80, 45].map((height, index) => (
              <Skeleton key={index} className="flex-1 rounded-t-md" style={{ height: `${height}%` }} />
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-4 w-36" />
          <div className="mt-6 space-y-4">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="space-y-2">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-3 w-10" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-4 h-40 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {Array.from({ length: 3 }, (_, column) => (
        <div key={column} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-8 rounded-full" />
          </div>
          <div className="mt-4 space-y-3">
            {Array.from({ length: 3 }, (_, card) => (
              <div key={card} className="space-y-2 rounded-lg border border-border/70 p-3">
                <Skeleton className="h-4 w-36 max-w-full" />
                <Skeleton className="h-3 w-24" />
                <div className="flex gap-2 pt-1">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-12 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SplitSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <Skeleton className="h-9 w-full rounded-lg" />
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 rounded-lg border border-border/70 p-3">
            <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-32 max-w-full" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
        <Skeleton className="h-10 w-full rounded-lg" />
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="space-y-2 rounded-lg border border-border/70 p-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      <div className="space-y-2 rounded-xl border border-border bg-card p-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full rounded-lg" />
        ))}
      </div>
      <div className="space-y-4 rounded-xl border border-border bg-card p-6">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3 w-80 max-w-full" />
        <div className="grid gap-4 pt-2 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <Skeleton className="h-9 w-32 rounded-lg" />
      </div>
    </div>
  );
}

function CalendarSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-40" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-8 w-20 rounded-lg" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
        {Array.from({ length: 35 }, (_, index) => (
          <Skeleton key={index} className="h-20 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function BodySkeleton({ body, columns }: { body: SkeletonBody; columns: number }) {
  switch (body) {
    case "calendar":
      return <CalendarSkeleton />;
    case "board":
      return <BoardSkeleton />;
    case "charts":
      return <ChartsSkeleton />;
    case "list":
      return <ListSkeleton />;
    case "settings":
      return <SettingsSkeleton />;
    case "split":
      return <SplitSkeleton />;
    case "table":
      return <TableSkeleton columns={columns} />;
  }
}

export function ModuleSkeleton({
  kind,
  contentOnly = false,
}: {
  kind: SkeletonKind;
  contentOnly?: boolean;
}) {
  const config = CONFIG[kind];

  if (contentOnly) {
    return (
      <div role="status" aria-live="polite" aria-label={`Loading ${config.title}`}>
        <BodySkeleton body={config.body} columns={config.columns} />
        <span className="sr-only">Loading {config.title} content.</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${config.title}`}
      className="space-y-5"
    >
      <HeaderSkeleton
        title={config.title}
        subtitle={config.subtitle}
        tabs={config.tabs}
        action={config.stats > 0}
      />
      <StatsSkeleton count={config.stats} />
      <BodySkeleton body={config.body} columns={config.columns} />
      <span className="sr-only">Loading {config.title}.</span>
    </div>
  );
}
