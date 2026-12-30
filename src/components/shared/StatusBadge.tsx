import { Badge } from "@/components/ui/badge";

type StatusTone = "success" | "warning" | "destructive" | "info" | "secondary";

const STATUS_MAP: Record<string, { tone: StatusTone; label: string }> = {
  paid: { tone: "success", label: "Paid" },
  active: { tone: "success", label: "Active" },
  free: { tone: "success", label: "Free" },
  done: { tone: "success", label: "Done" },
  completed: { tone: "success", label: "Completed" },
  dispensed: { tone: "success", label: "Dispensed" },
  handed_over: { tone: "success", label: "Handed Over" },
  approved: { tone: "success", label: "Approved" },
  ready: { tone: "info", label: "Ready" },
  present: { tone: "info", label: "Present" },
  in_consultation: { tone: "info", label: "In Consultation" },
  in_progress: { tone: "info", label: "In Progress" },
  new: { tone: "info", label: "New" },
  partial: { tone: "warning", label: "Partial" },
  unpaid: { tone: "warning", label: "Unpaid" },
  waiting_payment: { tone: "warning", label: "Waiting Payment" },
  pending: { tone: "warning", label: "Pending" },
  scheduled: { tone: "secondary", label: "Scheduled" },
  occupied: { tone: "warning", label: "Occupied" },
  suspended: { tone: "destructive", label: "Suspended" },
  inactive: { tone: "destructive", label: "Inactive" },
  cancelled: { tone: "destructive", label: "Cancelled" },
  rejected: { tone: "destructive", label: "Rejected" },
  low_stock: { tone: "warning", label: "Low Stock" },
  expired: { tone: "destructive", label: "Expired" },
};

const DOT_COLORS: Record<StatusTone, string> = {
  success: "bg-[#15803D]",
  warning: "bg-[#B45309]",
  destructive: "bg-[#B42318]",
  info: "bg-[#0F4C5C]",
  secondary: "bg-[#6B7280]",
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const key = status.toLowerCase();
  const mapped = STATUS_MAP[key] ?? {
    tone: "secondary" as StatusTone,
    label: status.replaceAll("_", " "),
  };

  return (
    <Badge variant={mapped.tone}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_COLORS[mapped.tone]}`} />
      <span>{label ?? mapped.label}</span>
    </Badge>
  );
}
