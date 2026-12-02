"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Plus,
  Radio,
  Search,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ColorAvatar, KpiCard, StatusPill } from "@/components/shared/ui-bits";
import {
  createRadiologyOrderAction,
  getRadiologySnapshotAction,
  listRadiologyPatientsAction,
  updateRadiologyOrderAction,
} from "@/features/radiology/actions";
import type {
  RadiologyOrder,
  RadiologyPatient,
  RadiologyPriority,
  RadiologySnapshot,
  RadiologyStatus,
} from "@/features/radiology/radiology-types";
import { MODALITY_VALUES } from "@/features/radiology/schema";
import { useAppStore } from "@/store/app-store";

const STATUS_INFO: Record<
  RadiologyStatus,
  { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }
> = {
  ordered: { label: "Ordered", tone: "neutral" },
  in_progress: { label: "In Progress", tone: "warning" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

const PRIORITY_INFO: Record<
  RadiologyPriority,
  { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }
> = {
  routine: { label: "Routine", tone: "neutral" },
  urgent: { label: "Urgent", tone: "warning" },
  stat: { label: "STAT", tone: "danger" },
};

const TABS: { key: "all" | RadiologyStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "ordered", label: "Ordered" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

function formatWhen(value: string): string {
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function accession(order: RadiologyOrder): string {
  return `IMG-${order.id.slice(0, 8).toUpperCase()}`;
}

export default function Radiology() {
  const { pushToast } = useAppStore();
  const [snapshot, setSnapshot] = useState<RadiologySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [newOpen, setNewOpen] = useState(false);
  const [reportOrder, setReportOrder] = useState<RadiologyOrder | null>(null);

  useEffect(() => {
    let active = true;

    getRadiologySnapshotAction()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setSnapshot({
            orders: result.orders,
            stats: result.stats,
            canCreate: result.canCreate,
            canUpdate: result.canUpdate,
          });
          setLoadError("");
        } else {
          setSnapshot(null);
          setLoadError(result.error);
        }
      })
      .catch(() => {
        if (!active) return;
        setSnapshot(null);
        setLoadError("Could not load imaging orders. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const reload = () => {
    setLoading(true);
    setRefreshKey((value) => value + 1);
  };

  const orders = useMemo(() => snapshot?.orders ?? [], [snapshot]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesTab = activeTab === "all" || order.status === activeTab;
      if (!matchesTab) return false;
      if (!query) return true;
      return [
        order.patientName,
        order.patientMrn,
        order.examName,
        order.modality,
        order.bodyPart,
        accession(order),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [orders, search, activeTab]);

  const runUpdate = async (
    order: RadiologyOrder,
    status: "in_progress" | "cancelled",
  ) => {
    const result = await updateRadiologyOrderAction({
      orderId: order.id,
      version: order.version,
      status,
    });
    if (!result.ok) {
      pushToast({ title: "Update failed", description: result.error, variant: "danger" });
      return;
    }
    pushToast({
      title: status === "in_progress" ? "Exam started" : "Order cancelled",
      variant: "success",
    });
    reload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
              Radiology & Imaging
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Radiology</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Imaging worklist, exam status and reports
          </p>
        </div>
        {snapshot?.canCreate && (
          <Button
            size="sm"
            className="h-9 bg-brand-600 hover:bg-brand-700"
            onClick={() => setNewOpen(true)}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Imaging Order
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard
          label="Total Studies"
          value={snapshot?.stats.total ?? 0}
          icon={Radio}
          accent="brand"
          delay={0}
        />
        <KpiCard
          label="Waiting"
          value={snapshot?.stats.ordered ?? 0}
          icon={Clock}
          accent="amber"
          delay={0.05}
        />
        <KpiCard
          label="In Progress"
          value={snapshot?.stats.inProgress ?? 0}
          icon={Activity}
          accent="blue"
          delay={0.1}
        />
        <KpiCard
          label="Completed"
          value={snapshot?.stats.completed ?? 0}
          icon={CheckCircle2}
          accent="emerald"
          delay={0.15}
        />
      </div>

      <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by patient, MRN, exam or accession..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-lg overflow-x-auto">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.key
                    ? "bg-card text-foreground shadow-soft"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Loading imaging orders.
          </div>
        ) : loadError ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium text-foreground">{loadError}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
              Retry
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Radio className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm text-muted-foreground">
              {orders.length === 0 ? "No imaging orders yet." : "No orders match this filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-accent/30 border-b border-border">
                <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="py-2.5 pl-4 font-medium">Accession</th>
                  <th className="py-2.5 font-medium">Patient</th>
                  <th className="py-2.5 font-medium">Exam</th>
                  <th className="py-2.5 font-medium">Modality</th>
                  <th className="py-2.5 font-medium">Ordered By</th>
                  <th className="py-2.5 font-medium">Time</th>
                  <th className="py-2.5 font-medium">Priority</th>
                  <th className="py-2.5 font-medium">Status</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order, index) => (
                  <motion.tr
                    key={order.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: index * 0.03 }}
                    className="border-b border-border/50 hover:bg-accent/30 transition-colors"
                  >
                    <td className="py-3 pl-4">
                      <span className="text-xs font-mono text-brand-600 font-semibold">
                        {accession(order)}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <ColorAvatar name={order.patientName} color="brand" size="sm" />
                        <div>
                          <p className="text-sm font-medium">{order.patientName}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {order.patientMrn}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3">
                      <p className="text-sm">{order.examName}</p>
                      {order.bodyPart && (
                        <p className="text-[11px] text-muted-foreground">{order.bodyPart}</p>
                      )}
                    </td>
                    <td className="py-3">
                      <Badge variant="outline">{order.modality}</Badge>
                    </td>
                    <td className="py-3 text-xs text-muted-foreground">{order.providerName}</td>
                    <td className="py-3 text-xs tabular-nums text-muted-foreground">
                      {formatWhen(order.createdAt)}
                    </td>
                    <td className="py-3">
                      <StatusPill status={PRIORITY_INFO[order.priority].tone}>
                        {PRIORITY_INFO[order.priority].label}
                      </StatusPill>
                    </td>
                    <td className="py-3">
                      <StatusPill status={STATUS_INFO[order.status].tone}>
                        {STATUS_INFO[order.status].label}
                      </StatusPill>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        {snapshot?.canUpdate && order.status === "ordered" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => void runUpdate(order, "in_progress")}
                          >
                            Start
                          </Button>
                        )}
                        {snapshot?.canUpdate && order.status === "in_progress" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setReportOrder(order)}
                          >
                            <FileText className="h-3.5 w-3.5 mr-1" />
                            Report
                          </Button>
                        )}
                        {(order.status === "ordered" || order.status === "in_progress") &&
                          snapshot?.canUpdate && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-rose-600"
                              title="Cancel order"
                              onClick={() => void runUpdate(order, "cancelled")}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        {order.report && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            title="View report"
                            onClick={() =>
                              pushToast({
                                title: order.examName,
                                description: order.report ?? "",
                                variant: "info",
                              })
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {order.status === "completed" && order.report && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            title="Print report"
                            onClick={() =>
                              pushToast({
                                title: "Report ready",
                                description: `${order.examName} — ${order.patientName}`,
                                variant: "success",
                              })
                            }
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <NewRadiologyOrderDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onCreated={() => {
          setNewOpen(false);
          reload();
        }}
      />

      {reportOrder && (
        <RadiologyReportDialog
          key={reportOrder.id}
          order={reportOrder}
          onOpenChange={(open) => {
            if (!open) setReportOrder(null);
          }}
          onSaved={() => {
            setReportOrder(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function NewRadiologyOrderDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const { pushToast } = useAppStore();
  const [patients, setPatients] = useState<RadiologyPatient[]>([]);
  const [patientsError, setPatientsError] = useState("");
  const [patientId, setPatientId] = useState("");
  const [examName, setExamName] = useState("");
  const [modality, setModality] = useState<(typeof MODALITY_VALUES)[number]>("X-Ray");
  const [bodyPart, setBodyPart] = useState("");
  const [priority, setPriority] = useState<RadiologyPriority>("routine");
  const [clinicalNote, setClinicalNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;

    listRadiologyPatientsAction().then((result) => {
      if (!active) return;
      if (result.ok) {
        setPatients(result.patients);
      } else {
        setPatients([]);
        setPatientsError(result.error);
      }
    });

    return () => {
      active = false;
    };
  }, [open]);

  const reset = () => {
    setPatientId("");
    setExamName("");
    setModality("X-Ray");
    setBodyPart("");
    setPriority("routine");
    setClinicalNote("");
    setError("");
  };

  const submit = async () => {
    if (pending) return;
    setPending(true);
    setError("");

    const result = await createRadiologyOrderAction({
      patientId,
      examName,
      modality,
      bodyPart,
      priority,
      clinicalNote,
    });

    setPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({ title: "Imaging order created", variant: "success" });
    reset();
    onCreated();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>New Imaging Order</DialogTitle>
          <DialogDescription>Create a walk-in radiology exam for a patient.</DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        {patientsError && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            {patientsError}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Label htmlFor="radiology-patient" className="text-xs text-muted-foreground">
              Patient
            </Label>
            <select
              id="radiology-patient"
              value={patientId}
              onChange={(event) => setPatientId(event.target.value)}
              className="mt-1 w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
            >
              <option value="">Select a patient...</option>
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.name} ({patient.mrn})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="radiology-exam" className="text-xs text-muted-foreground">
              Exam name
            </Label>
            <Input
              id="radiology-exam"
              value={examName}
              onChange={(event) => setExamName(event.target.value)}
              placeholder="e.g. Chest X-Ray PA"
              className="mt-1 h-9"
              maxLength={120}
            />
          </div>

          <div>
            <Label htmlFor="radiology-modality" className="text-xs text-muted-foreground">
              Modality
            </Label>
            <select
              id="radiology-modality"
              value={modality}
              onChange={(event) =>
                setModality(event.target.value as (typeof MODALITY_VALUES)[number])
              }
              className="mt-1 w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
            >
              {MODALITY_VALUES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="radiology-body-part" className="text-xs text-muted-foreground">
              Body part
            </Label>
            <Input
              id="radiology-body-part"
              value={bodyPart}
              onChange={(event) => setBodyPart(event.target.value)}
              placeholder="e.g. Chest"
              className="mt-1 h-9"
              maxLength={80}
            />
          </div>

          <div>
            <Label htmlFor="radiology-priority" className="text-xs text-muted-foreground">
              Priority
            </Label>
            <select
              id="radiology-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as RadiologyPriority)}
              className="mt-1 w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
            >
              <option value="routine">Routine</option>
              <option value="urgent">Urgent</option>
              <option value="stat">STAT</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="radiology-note" className="text-xs text-muted-foreground">
              Clinical note
            </Label>
            <Textarea
              id="radiology-note"
              value={clinicalNote}
              onChange={(event) => setClinicalNote(event.target.value)}
              placeholder="Reason for the exam, relevant history..."
              className="mt-1 min-h-[72px]"
              maxLength={1000}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            onClick={() => void submit()}
            disabled={pending || !patientId || !examName.trim()}
          >
            {pending ? "Creating..." : "Create Order"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RadiologyReportDialog({
  order,
  onOpenChange,
  onSaved,
}: {
  order: RadiologyOrder;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { pushToast } = useAppStore();
  const [report, setReport] = useState(order.report ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (pending) return;
    setPending(true);
    setError("");

    const result = await updateRadiologyOrderAction({
      orderId: order.id,
      version: order.version,
      report,
    });

    setPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({ title: "Radiology report saved", variant: "success" });
    onSaved();
  };

  return (
    <Dialog open={!!order} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Radiology Report</DialogTitle>
          <DialogDescription>
            {order.examName} — {order.patientName} ({order.patientMrn})
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div>
          <Label htmlFor="radiology-report" className="text-xs text-muted-foreground">
            Findings and impression
          </Label>
          <Textarea
            id="radiology-report"
            value={report}
            onChange={(event) => setReport(event.target.value)}
            placeholder="Describe the findings and impression..."
            className="mt-1 min-h-[180px]"
            maxLength={4000}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            onClick={() => void submit()}
            disabled={pending || !report.trim()}
          >
            {pending ? "Saving..." : "Save Report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
