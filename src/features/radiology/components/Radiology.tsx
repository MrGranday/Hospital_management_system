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
  Library,
  Plus,
  Radio,
  Search,
  Upload,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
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
  createImagingExamAction,
  createRadiologyOrderAction,
  deleteRadiologyAttachmentAction,
  getRadiologyAttachmentUrlAction,
  getRadiologySnapshotAction,
  listImagingExamsAction,
  listRadiologyAttachmentsAction,
  listRadiologyPatientsAction,
  saveRadiologyReportAction,
  startRadiologyStudyAction,
  updateRadiologyOrderAction,
  uploadRadiologyAttachmentAction,
} from "@/features/radiology/actions";
import type {
  ImagingExamUi,
  RadiologyAttachmentUi,
  RadiologyOrder,
  RadiologyPatient,
  RadiologyPriority,
  RadiologySnapshot,
  RadiologyStatus,
} from "@/features/radiology/radiology-types";
import { MODALITY_VALUES } from "@/features/radiology/schema";
import { printRadiologyReport } from "@/lib/print";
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
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [reportOrder, setReportOrder] = useState<RadiologyOrder | null>(null);
  const [overrideOrder, setOverrideOrder] = useState<RadiologyOrder | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [startError, setStartError] = useState("");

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
            canVerify: result.canVerify,
            canPrint: result.canPrint,
            canUpload: result.canUpload,
            canManageCatalog: result.canManageCatalog,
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

  const runStart = async (order: RadiologyOrder, reason?: string) => {
    const result = await startRadiologyStudyAction({
      orderId: order.id,
      overrideReason: reason,
    });

    if (!result.ok) {
      if (result.code === "payment_required" && !reason) {
        setStartError(result.error);
        setOverrideOrder(order);
        return;
      }
      pushToast({ title: "Could not start the study", description: result.error, variant: "danger" });
      return;
    }

    setOverrideOrder(null);
    setOverrideReason("");
    setStartError("");
    pushToast({ title: "Study started", description: `${order.examName} — ${order.patientName}`, variant: "success" });
    reload();
  };

  const handlePrint = (order: RadiologyOrder) => {
    printRadiologyReport({
      number: accession(order),
      patientName: order.patientName,
      mrn: order.patientMrn,
      date: order.reportFinalizedAt ?? order.performedAt ?? order.updatedAt,
      orderedBy: order.providerName,
      examName: order.examName,
      modality: order.modality,
      bodyPart: order.bodyPart,
      findings: order.reportFindings ?? order.report ?? "No report recorded.",
      impression: order.reportImpression ?? "",
      version: order.reportVersion || 1,
      radiologistName: order.performedByName ?? "",
    });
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
        <div className="flex items-center gap-2">
          {snapshot?.canManageCatalog && (
            <Button size="sm" variant="outline" className="h-9" onClick={() => setCatalogOpen(true)}>
              <Library className="h-4 w-4 mr-1.5" />
              Exam Catalog
            </Button>
          )}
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
          <ModuleSkeleton kind="radiology" contentOnly />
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
                            onClick={() => void runStart(order)}
                          >
                            Start
                          </Button>
                        )}
                        {snapshot?.canUpdate &&
                          (order.status === "in_progress" || order.status === "completed") && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => setReportOrder(order)}
                            >
                              <FileText className="h-3.5 w-3.5 mr-1" />
                              {order.reportFinalizedAt ? "Amend" : "Report"}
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
                            onClick={() => setReportOrder(order)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {order.reportFinalizedAt && snapshot?.canPrint && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            title="Print report"
                            onClick={() => handlePrint(order)}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {order.attachmentCount > 0 && (
                          <Badge variant="secondary" className="text-[10px]">{order.attachmentCount}</Badge>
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
          canVerify={snapshot?.canVerify ?? false}
          canUpload={snapshot?.canUpload ?? false}
          onOpenChange={(open) => {
            if (!open) setReportOrder(null);
          }}
          onSaved={() => {
            setReportOrder(null);
            reload();
          }}
        />
      )}

      <RadiologyCatalogDialog
        open={catalogOpen}
        onOpenChange={setCatalogOpen}
        onChanged={reload}
      />

      <Dialog open={!!overrideOrder} onOpenChange={(open) => { if (!open) { setOverrideOrder(null); setOverrideReason(""); setStartError(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Start without payment?</DialogTitle>
            <DialogDescription>
              {overrideOrder ? `${overrideOrder.examName} for ${overrideOrder.patientName} has an unpaid charge.` : ""}
            </DialogDescription>
          </DialogHeader>
          {startError && <p className="text-xs text-amber-700">{startError}</p>}
          <div>
            <Label htmlFor="radiology-override" className="text-xs text-muted-foreground">Override reason</Label>
            <Textarea
              id="radiology-override"
              value={overrideReason}
              onChange={(event) => setOverrideReason(event.target.value)}
              placeholder="Why is the study starting before payment?"
              className="mt-1 min-h-[72px]"
              maxLength={300}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOverrideOrder(null); setOverrideReason(""); setStartError(""); }}>Cancel</Button>
            <Button
              className="bg-brand-600 hover:bg-brand-700"
              disabled={!overrideOrder || overrideReason.trim().length < 3}
              onClick={() => { if (overrideOrder) void runStart(overrideOrder, overrideReason); }}
            >
              Start study
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
  const [exams, setExams] = useState<ImagingExamUi[]>([]);
  const [examsError, setExamsError] = useState("");
  const [patientId, setPatientId] = useState("");
  const [examId, setExamId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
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

    listImagingExamsAction().then((result) => {
      if (!active) return;
      if (result.ok) {
        setExams(result.exams);
      } else {
        setExams([]);
        setExamsError(result.error);
      }
    });

    return () => {
      active = false;
    };
  }, [open]);

  const reset = () => {
    setPatientId("");
    setExamId("");
    setScheduledAt("");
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
      examId,
      priority,
      clinicalNote,
      scheduledAt: scheduledAt || null,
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

  const selectedExam = exams.find((exam) => exam.id === examId);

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
              Exam
            </Label>
            <select
              id="radiology-exam"
              value={examId}
              onChange={(event) => setExamId(event.target.value)}
              className="mt-1 w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
            >
              <option value="">Select an exam...</option>
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name} — {exam.modality}
                  {exam.bodyPart ? ` (${exam.bodyPart})` : ""}
                </option>
              ))}
            </select>
            {examsError && <p className="mt-1 text-[11px] text-amber-700">{examsError}</p>}
            {selectedExam?.prepInstructions && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Prep: {selectedExam.prepInstructions}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="radiology-schedule" className="text-xs text-muted-foreground">
              Scheduled time
            </Label>
            <Input
              id="radiology-schedule"
              type="datetime-local"
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
              className="mt-1 h-9"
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
            disabled={pending || !patientId || !examId}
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
  canVerify,
  canUpload,
  onOpenChange,
  onSaved,
}: {
  order: RadiologyOrder;
  canVerify: boolean;
  canUpload: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { pushToast } = useAppStore();
  const [findings, setFindings] = useState(order.reportFindings ?? "");
  const [impression, setImpression] = useState(order.reportImpression ?? "");
  const [amendReason, setAmendReason] = useState("");
  const [finalize, setFinalize] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [attachments, setAttachments] = useState<RadiologyAttachmentUi[]>([]);
  const [uploading, setUploading] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState("");

  const isFinalized = Boolean(order.reportFinalizedAt);

  useEffect(() => {
    let active = true;
    void listRadiologyAttachmentsAction(order.id).then((result) => {
      if (!active) return;
      if (result.ok) setAttachments(result.attachments);
      else setAttachmentError(result.error);
    });
    return () => {
      active = false;
    };
  }, [order.id]);

  const applyTemplate = () => {
    if (order.modality === "Ultrasound") {
      setFindings("No focal lesion, free fluid or abnormal vascularity identified.");
    } else if (order.modality === "CT" || order.modality === "MRI") {
      setFindings("No acute intracranial abnormality. No mass, hemorrhage or midline shift.");
    } else {
      setFindings("No acute fracture, dislocation or significant soft tissue abnormality.");
    }
    setImpression("No acute abnormality.");
  };

  const submit = async () => {
    if (pending) return;
    if (finalize && !canVerify) {
      setError("You do not have permission to finalize reports.");
      return;
    }
    setPending(true);
    setError("");

    const result = await saveRadiologyReportAction({
      orderId: order.id,
      findings,
      impression,
      finalize,
      amendReason: isFinalized ? amendReason : undefined,
    });

    setPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({
      title: finalize ? `Report finalized (v${result.version})` : "Report draft saved",
      variant: "success",
    });

    if (finalize) {
      printRadiologyReport({
        number: accession(order),
        patientName: order.patientName,
        mrn: order.patientMrn,
        date: new Date().toISOString(),
        orderedBy: order.providerName,
        examName: order.examName,
        modality: order.modality,
        bodyPart: order.bodyPart,
        findings,
        impression,
        version: result.version,
        radiologistName: order.performedByName ?? "",
      });
    }

    onSaved();
  };

  const upload = async (file: File | null) => {
    if (!file || uploading) return;
    setUploading(true);
    setAttachmentError("");
    const formData = new FormData();
    formData.set("orderId", order.id);
    formData.set("file", file);
    const result = await uploadRadiologyAttachmentAction(formData);
    setUploading(false);

    if (!result.ok) {
      setAttachmentError(result.error);
      return;
    }

    const refreshed = await listRadiologyAttachmentsAction(order.id);
    if (refreshed.ok) setAttachments(refreshed.attachments);
    pushToast({ title: "Attachment uploaded", variant: "success" });
  };

  const removeAttachment = async (attachmentId: string) => {
    const result = await deleteRadiologyAttachmentAction(attachmentId);
    if (!result.ok) {
      setAttachmentError(result.error);
      return;
    }
    setAttachments((prev) => prev.filter((entry) => entry.id !== attachmentId));
  };

  const viewAttachment = async (attachmentId: string) => {
    if (viewingId) return;
    setViewingId(attachmentId);
    setAttachmentError("");
    const viewer = window.open("", "_blank");
    if (viewer) {
      viewer.opener = null;
    }

    const result = await getRadiologyAttachmentUrlAction(attachmentId);
    setViewingId(null);

    if (!result.ok) {
      viewer?.close();
      setAttachmentError(result.error);
      return;
    }

    if (viewer) {
      viewer.location.href = result.url;
    } else {
      window.open(result.url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <Dialog open={!!order} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Radiology Report</DialogTitle>
          <DialogDescription>
            {order.examName} — {order.patientName} ({order.patientMrn})
            {order.reportVersion > 0 ? ` · version ${order.reportVersion}` : ""}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        {isFinalized && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            This report is finalized. Saving creates a new amended version.
          </p>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="radiology-findings" className="text-xs text-muted-foreground">Findings</Label>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={applyTemplate}>Use normal template</Button>
          </div>
          <Textarea
            id="radiology-findings"
            value={findings}
            onChange={(event) => setFindings(event.target.value)}
            placeholder="Describe the findings..."
            className="min-h-[140px]"
            maxLength={4000}
          />
          <div>
            <Label htmlFor="radiology-impression" className="text-xs text-muted-foreground">Impression</Label>
            <Textarea
              id="radiology-impression"
              value={impression}
              onChange={(event) => setImpression(event.target.value)}
              placeholder="Summarize the clinical impression..."
              className="mt-1 min-h-[80px]"
              maxLength={2000}
            />
          </div>

          {isFinalized && (
            <div>
              <Label htmlFor="radiology-amend" className="text-xs text-muted-foreground">Amend reason</Label>
              <Input
                id="radiology-amend"
                value={amendReason}
                onChange={(event) => setAmendReason(event.target.value)}
                placeholder="Why is this report being amended?"
                className="mt-1 h-9"
                maxLength={300}
              />
            </div>
          )}

          <div>
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground mb-2">Attachments</p>
            {attachmentError && <p className="text-[11px] text-rose-700 mb-1">{attachmentError}</p>}
            <div className="space-y-1">
              {attachments.map((attachment) => (
                <div key={attachment.id} className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2 py-1.5">
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{attachment.fileName}</p>
                    <p className="text-[10px] text-muted-foreground">{Math.round(attachment.sizeBytes / 1024)} KB</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[11px] text-brand-700"
                      disabled={viewingId === attachment.id}
                      onClick={() => void viewAttachment(attachment.id)}
                    >
                      <Eye className="h-3 w-3 mr-1" />
                      {viewingId === attachment.id ? "Opening..." : "View"}
                    </Button>
                    {canUpload && (
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px] text-rose-600" onClick={() => void removeAttachment(attachment.id)}>
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {attachments.length === 0 && <p className="text-[11px] text-muted-foreground">No files attached.</p>}
            </div>
            {canUpload && (
              <label className="mt-2 inline-flex items-center gap-1.5 text-xs text-brand-700 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Upload PDF or image"}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(event) => void upload(event.target.files?.[0] ?? null)}
                />
              </label>
            )}
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          {canVerify && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={finalize} onChange={(event) => setFinalize(event.target.checked)} />
              Finalize
            </label>
          )}
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            onClick={() => void submit()}
            disabled={pending || !findings.trim() || (finalize && isFinalized && amendReason.trim().length < 3)}
          >
            {pending ? "Saving..." : finalize ? "Finalize & Print" : "Save Draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RadiologyCatalogDialog({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const { pushToast } = useAppStore();
  const [exams, setExams] = useState<ImagingExamUi[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: "",
    name: "",
    modality: MODALITY_VALUES[0] as (typeof MODALITY_VALUES)[number],
    bodyPart: "",
    prepInstructions: "",
    price: "",
  });

  useEffect(() => {
    if (!open) return;
    let active = true;
    void listImagingExamsAction({ includeInactive: true }).then((result) => {
      if (!active) return;
      if (result.ok) setExams(result.exams);
      else setError(result.error);
    });
    return () => {
      active = false;
    };
  }, [open]);

  const reload = async () => {
    const result = await listImagingExamsAction({ includeInactive: true });
    if (result.ok) setExams(result.exams);
  };

  const add = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    const result = await createImagingExamAction({
      code: form.code,
      name: form.name,
      modality: form.modality,
      bodyPart: form.bodyPart,
      prepInstructions: form.prepInstructions,
      priceMinor: form.price.trim() ? Math.round(Number(form.price) * 100) : 0,
    });
    setSaving(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({ title: "Exam added", description: form.name, variant: "success" });
    setForm({ code: "", name: "", modality: MODALITY_VALUES[0], bodyPart: "", prepInstructions: "", price: "" });
    await reload();
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Exam Catalog</DialogTitle>
          <DialogDescription>Modality, body part, preparation and price for imaging orders.</DialogDescription>
        </DialogHeader>
        {error && <p className="text-xs text-rose-700">{error}</p>}
        <div className="grid sm:grid-cols-3 gap-2 rounded-lg border border-border p-3">
          <Input placeholder="Code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} className="h-9" />
          <Input placeholder="Exam name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="h-9 sm:col-span-2" />
          <select
            value={form.modality}
            onChange={(event) => setForm({ ...form, modality: event.target.value as (typeof MODALITY_VALUES)[number] })}
            className="h-9 rounded-md border border-border bg-card px-2 text-sm"
          >
            {MODALITY_VALUES.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
          <Input placeholder="Body part" value={form.bodyPart} onChange={(event) => setForm({ ...form, bodyPart: event.target.value })} className="h-9" />
          <Input placeholder="Price (major units)" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} className="h-9" />
          <Input placeholder="Preparation instructions" value={form.prepInstructions} onChange={(event) => setForm({ ...form, prepInstructions: event.target.value })} className="h-9 sm:col-span-2" />
          <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" disabled={saving || !form.code.trim() || !form.name.trim()} onClick={() => void add()}>
            Add exam
          </Button>
        </div>
        {exams.length === 0 ? (
          <div className="divide-y divide-border/50">
            <p className="py-6 text-center text-sm text-muted-foreground">No exams configured.</p>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {exams.map((exam) => (
              <div key={exam.id} className="py-2 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{exam.name} <span className="text-[11px] font-mono text-muted-foreground">{exam.code}</span></p>
                  <p className="text-[11px] text-muted-foreground">{exam.modality}{exam.bodyPart ? ` · ${exam.bodyPart}` : ""}{exam.prepInstructions ? ` · ${exam.prepInstructions}` : ""}</p>
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">{(exam.priceMinor / 100).toFixed(2)}</span>
                {!exam.isActive && <Badge variant="secondary" className="text-[10px]">Inactive</Badge>}
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
