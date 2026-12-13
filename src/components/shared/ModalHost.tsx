"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Search, Plus, Trash2, CreditCard, Banknote,
  CheckCircle2, Pill, User, Calendar, FlaskConical, Wallet,
  BedDouble, FileText, AlertTriangle, Stethoscope, Activity,
  Smile, DollarSign,
} from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { createPatientForUi, listPatientsForUi } from "@/features/patients/ui-actions";
import { createAppointmentForUi, listProvidersForUi } from "@/features/appointments/ui-actions";
import {
  createEmrNoteAction,
  createPrescriptionForUi,
  listPatientAllergiesForUi,
  listPrescriptionMedicationsForUi,
  type PatientAllergyUi,
  type PrescriptionMedicationOption,
} from "@/features/emr";
import { findAllergyConflicts } from "@/features/emr/allergy-check";
import {
  createLabOrderForUi,
  createWalkInLabOrderForUi,
  listLabProvidersForUi,
  listLabTestsForUi,
  saveLabResultsForUi,
  searchWalkInCustomersForUi,
  verifyLabOrderForUi,
} from "@/features/lab/ui-actions";
import type { LabFlag, LabOrderUi, LabTestUi } from "@/features/lab/lab-types";
import { createInvoiceForUi, recordPaymentForUi } from "@/features/billing/ui-actions";
import type { InvoiceUi } from "@/features/billing/billing-types";
import { formatMoney } from "@/lib/money";
import type { Patient } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { printPrescription, printLabReport } from "@/lib/print";

// === ModalHost ===
export function ModalHost() {
  const { activeModal, closeModal, toasts, dismissToast } = useAppStore();
  return (
    <>
      <AnimatePresence>
        {activeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm"
            onClick={closeModal}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {activeModal === "newPrescription" && <NewPrescriptionModal key="rx" onClose={closeModal} />}
        {activeModal === "newPatient" && <NewPatientModal key="np" onClose={closeModal} />}
        {activeModal === "newInvoice" && <NewInvoiceModal key="ni" onClose={closeModal} />}
        {activeModal === "newAppointment" && <NewAppointmentModal key="na" onClose={closeModal} />}
        {activeModal === "newLabOrder" && <NewLabOrderModal key="nl" onClose={closeModal} />}
        {activeModal === "newNote" && <NewNoteModal key="nn" onClose={closeModal} />}
        {activeModal === "collectPayment" && <CollectPaymentModal key="cp" onClose={closeModal} />}
        {activeModal === "viewLabResult" && <LabResultModal key="vr" onClose={closeModal} />}
      </AnimatePresence>
      <ToastStack toasts={toasts} dismissToast={dismissToast} />
    </>
  );
}

function ToastStack({ toasts, dismissToast }: { toasts: any[]; dismissToast: (id: string) => void }) {
  const icons: Record<string, React.ElementType> = { success: CheckCircle2, warning: AlertTriangle, info: FileText, danger: AlertTriangle };
  const colors: Record<string, string> = { success: "border-emerald-200 bg-emerald-50", warning: "border-amber-200 bg-amber-50", info: "border-brand-200 bg-brand-50", danger: "border-rose-200 bg-rose-50" };
  const iconColors: Record<string, string> = { success: "text-emerald-600", warning: "text-amber-600", info: "text-brand-600", danger: "text-rose-600" };
  return (
    <div className="fixed top-4 right-4 z-[200] space-y-2 max-w-sm">
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon = icons[t.variant] || CheckCircle2;
          return (
            <motion.div key={t.id} initial={{ opacity: 0, x: 50, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 50, scale: 0.9 }} className={cn("pointer-events-auto rounded-xl border shadow-premium p-4 flex items-start gap-3", colors[t.variant])}>
              <Icon className={cn("h-5 w-5 shrink-0 mt-0.5", iconColors[t.variant])} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>}
              </div>
              <button onClick={() => dismissToast(t.id)} className="text-muted-foreground hover:text-foreground shrink-0"><X className="h-4 w-4" /></button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// === ModalShell ===
function ModalShell({ title, subtitle, icon: Icon, iconClass, onClose, children, footer, size = "md" }: any) {
  const sizes: Record<string, string> = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-5xl" };
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }} className="fixed inset-0 z-[110] flex items-center justify-center p-4 pointer-events-none">
      <div className={cn("w-full bg-card rounded-2xl shadow-premium border border-border overflow-hidden pointer-events-auto flex flex-col max-h-[90vh]", sizes[size])}>
        <div className="p-5 border-b border-border flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", iconClass || "bg-brand-50 text-brand-600")}><Icon className="h-5 w-5" /></div>
            <div><h2 className="text-lg font-semibold">{title}</h2>{subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}</div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-accent flex items-center justify-center text-muted-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="p-4 border-t border-border bg-accent/20">{footer}</div>}
      </div>
    </motion.div>
  );
}

function SubmitFooter({ onClose, onSubmit, label, icon: Icon, disabled }: any) {
  return (
    <div className="flex items-center justify-end gap-2">
      <Button variant="outline" onClick={onClose}>Cancel</Button>
      <Button className="bg-brand-600 hover:bg-brand-700" onClick={onSubmit} disabled={disabled}>{Icon && <Icon className="h-4 w-4 mr-1.5" />}{label}</Button>
    </div>
  );
}

// Combined patient list (live + static)
function useAllPatients(): Patient[] {
  const livePatients = useAppStore((s) => s.livePatients);
  const realPatients = useAppStore((s) => s.realPatients);
  return useMemo(() => realPatients ?? livePatients, [realPatients, livePatients]);
}

// === New Prescription Modal ===
type PrescriptionDraftItem = {
  id: string;
  medicationName: string;
  genericName?: string;
  itemId?: string;
  medicineId?: string;
  dosage: string;
  frequency: string;
  duration?: string;
  quantity: number;
  refills?: number;
  instructions?: string;
};

function NewPrescriptionModal({ onClose }: { onClose: () => void }) {
  const { closeModal, pushToast, modalContext } = useAppStore();
  const allPatients = useAllPatients();
  const [patient, setPatient] = useState<string>(modalContext?.patientId ?? "");
  const [visitId] = useState<string | undefined>(modalContext?.visitId);
  const [providerId, setProviderId] = useState("");
  const [providers, setProviders] = useState<{ id: string; name: string; specialty: string }[]>([]);
  const [medications, setMedications] = useState<PrescriptionMedicationOption[]>([]);
  const [allergyData, setAllergyData] = useState<{ patientId: string; allergies: PatientAllergyUi[] }>({
    patientId: "",
    allergies: [],
  });
  const [items, setItems] = useState<PrescriptionDraftItem[]>([]);
  const [medication, setMedication] = useState("");
  const [dosage, setDosage] = useState("");
  const [frequency, setFrequency] = useState("BID");
  const [duration, setDuration] = useState("7 days");
  const [quantity, setQuantity] = useState("30");
  const [notes, setNotes] = useState("");
  const [allergyOverride, setAllergyOverride] = useState(false);
  const [substitutionAllowed, setSubstitutionAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const allergies = useMemo(
    () => (allergyData.patientId === patient ? allergyData.allergies : []),
    [allergyData, patient],
  );
  const allergyLoading = Boolean(patient) && allergyData.patientId !== patient;

  useEffect(() => {
    let active = true;

    Promise.all([listProvidersForUi(), listPrescriptionMedicationsForUi()])
      .then(([providerResult, medicationResult]) => {
        if (!active) return;
        if (providerResult.ok) {
          setProviders(providerResult.providers);
          setProviderId((current) => current || providerResult.providers[0]?.id || "");
        } else {
          pushToast({ title: "Could not load providers", description: providerResult.error, variant: "danger" });
        }
        if (medicationResult.ok) {
          setMedications(medicationResult.medications);
        } else {
          pushToast({ title: "Could not load medications", description: medicationResult.error, variant: "danger" });
        }
      })
      .catch(() => {
        if (active) pushToast({ title: "Could not load prescription data", description: "Check your connection and try again.", variant: "danger" });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pushToast]);

  useEffect(() => {
    if (!patient) return;

    let active = true;
    listPatientAllergiesForUi({ patientId: patient })
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setAllergyData({ patientId: patient, allergies: result.allergies });
        } else {
          setAllergyData({ patientId: patient, allergies: [] });
          pushToast({ title: "Could not load allergies", description: result.error, variant: "warning" });
        }
      });

    return () => {
      active = false;
    };
  }, [patient, pushToast]);

  const conflictAllergens = useMemo(
    () => findAllergyConflicts(allergies, items),
    [allergies, items],
  );

  const handleAddItem = () => {
    const med = medications.find((m) => m.id === medication);
    if (!med) {
      pushToast({ title: "Select a medication", variant: "warning" });
      return;
    }
    const qty = Number.parseInt(quantity, 10);
    if (!Number.isInteger(qty) || qty <= 0) {
      pushToast({ title: "Enter a valid quantity", variant: "warning" });
      return;
    }
    const dose = dosage.trim() || [med.strength, med.genericName].filter(Boolean).join(" ") || med.name;

    setItems((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        medicationName: med.name,
        genericName: med.genericName || undefined,
        itemId: med.id,
        medicineId: med.medicineId ?? undefined,
        dosage: dose,
        frequency,
        duration: duration.trim() || undefined,
        quantity: qty,
        refills: 0,
      },
    ]);
    setMedication("");
    setDosage("");
    setQuantity("30");
  };

  const handleSubmit = async () => {
    if (pending) return;
    const p = allPatients.find((x) => x.id === patient);
    if (!p) { pushToast({ title: "Select a patient", variant: "warning" }); return; }
    if (!providerId) { pushToast({ title: "Select a provider", variant: "warning" }); return; }
    if (items.length === 0) { pushToast({ title: "Add at least one medication", variant: "warning" }); return; }
    if (conflictAllergens.length > 0 && !allergyOverride) {
      pushToast({
        title: "Allergy conflict",
        description: `Confirm the override before prescribing ${conflictAllergens.map((allergy) => allergy.allergen).join(", ")}.`,
        variant: "warning",
      });
      return;
    }

    setPending(true);
    const result = await createPrescriptionForUi({
      patientId: p.id,
      providerId,
      visitId,
      notes: notes.trim() || undefined,
      allowAllergyOverride: allergyOverride,
      substitutionAllowed,
      items: items.map((item) => ({
        medicationName: item.medicationName,
        genericName: item.genericName,
        itemId: item.itemId,
        medicineId: item.medicineId,
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
        quantity: item.quantity,
        refills: item.refills ?? 0,
        instructions: item.instructions,
      })),
    });
    setPending(false);

    if (!result.ok) {
      pushToast({ title: "Could not create prescription", description: result.error, variant: "danger" });
      if (result.allergyConflict) setAllergyOverride(false);
      return;
    }

    const rxNumber = `RX-${result.prescriptionId.slice(0, 8).toUpperCase()}`;
    const providerName = providers.find((provider) => provider.id === providerId)?.name ?? "Provider";
    pushToast({
      title: "Prescription created",
      description: `${items.length} medication${items.length === 1 ? "" : "s"} for ${p.name} sent to Pharmacy`,
      variant: "success",
    });
    printPrescription({
      number: rxNumber,
      patientName: p.name,
      mrn: p.mrn,
      date: new Date().toISOString(),
      doctorName: providerName,
      items: items.map((item) => ({
        name: item.medicationName,
        qty: item.quantity,
        dosage: item.dosage,
        frequency: item.frequency,
      })),
    });
    closeModal();
  };

  return (
    <ModalShell title="New Prescription" subtitle="Issue a multi-item medication order" icon={Pill} iconClass="bg-brand-50 text-brand-600" size="lg" onClose={onClose}
      footer={<SubmitFooter onClose={closeModal} onSubmit={handleSubmit} label={pending ? "Creating..." : "Create Prescription"} icon={Pill} disabled={pending || loading || !providerId || items.length === 0} />}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs uppercase text-muted-foreground">Patient</Label>
            <select value={patient} onChange={(e) => setPatient(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm">
              <option value="">Select...</option>
              {allPatients.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.mrn})</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs uppercase text-muted-foreground">Doctor</Label>
            <select value={providerId} onChange={(e) => setProviderId(e.target.value)} disabled={loading} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm">
              <option value="">{loading ? "Loading providers..." : providers.length === 0 ? "No providers" : "Select..."}</option>
              {providers.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialty ? ` · ${d.specialty}` : ""}</option>)}
            </select>
          </div>
        </div>

        <div className="rounded-lg border border-border/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Allergies</p>
            {allergyLoading ? <span className="text-[11px] text-muted-foreground">Checking...</span> : null}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {allergies.length === 0 ? (
              <span className="text-xs text-muted-foreground">No known active allergies.</span>
            ) : (
              allergies.map((allergy) => (
                <Badge key={allergy.id} variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                  {allergy.allergen}{allergy.severity ? ` · ${allergy.severity}` : ""}
                </Badge>
              ))
            )}
          </div>
        </div>

        <div className="rounded-lg border border-border/60 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Medications</p>
            <Badge variant="outline">{items.length} added</Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Medication</Label>
              <select value={medication} onChange={(e) => { setMedication(e.target.value); const med = medications.find((m) => m.id === e.target.value); if (med) setDosage([med.strength, med.genericName].filter(Boolean).join(" ")); }} disabled={loading} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm">
                <option value="">{loading ? "Loading medications..." : medications.length === 0 ? "No medications" : "Select..."}</option>
                {medications.map((m) => <option key={m.id} value={m.id}>{m.name}{m.genericName ? ` (${m.genericName})` : ""}{m.strength ? ` · ${m.strength}` : ""}{m.requiresPrescription ? "" : " · OTC"}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Dosage</Label>
              <Input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="e.g., 500mg" className="h-9 mt-1" />
            </div>
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Frequency</Label>
              <select value={frequency} onChange={(e) => setFrequency(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm">
                <option>BID</option><option>TID</option><option>QID</option><option>OD</option><option>PRN</option>
              </select>
            </div>
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Duration</Label>
              <Input value={duration} onChange={(e) => setDuration(e.target.value)} className="h-9 mt-1" />
            </div>
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Dispense Quantity</Label>
              <Input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-9 mt-1" />
            </div>
            <div className="flex items-end">
              <Button type="button" variant="outline" className="w-full h-9" onClick={handleAddItem} disabled={loading}>
                <Plus className="h-4 w-4" />
                Add medication
              </Button>
            </div>
          </div>

          {items.length > 0 ? (
            <div className="space-y-2">
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 rounded-md bg-muted/40 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{item.medicationName}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.dosage} · {item.frequency}{item.duration ? ` · ${item.duration}` : ""} · Qty {item.quantity}
                    </p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} aria-label={`Remove ${item.medicationName}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Add one or more medications to this prescription.</p>
          )}
        </div>

        <div>
          <Label className="text-xs uppercase text-muted-foreground">Notes</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional instructions or clinical notes" className="mt-1 min-h-[64px]" />
        </div>

        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={substitutionAllowed}
            onChange={(e) => setSubstitutionAllowed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border"
          />
          Allow the pharmacist to substitute a different medicine (same strength and form) with a recorded reason.
        </label>

        {conflictAllergens.length > 0 ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  Allergy conflict: {conflictAllergens.map((allergy) => allergy.allergen).join(", ")}
                </p>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input type="checkbox" checked={allergyOverride} onChange={(e) => setAllergyOverride(e.target.checked)} className="h-4 w-4 rounded border-amber-400" />
                  I confirm this prescription despite the allergy warning.
                </label>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}

// === New Invoice Modal (Context-Aware Billing) ===
function NewInvoiceModal({ onClose }: { onClose: () => void }) {
  const {
    closeModal,
    pushToast,
    logActivity,
    modalContext,
    realPatients,
    setRealPatients,
    bumpBillingVersion,
    currency,
    taxRate,
  } = useAppStore();
  const context = modalContext as unknown as { patientId?: string } | undefined;
  const allPatients = useAllPatients();
  const [serviceType, setServiceType] = useState<string>("");
  const [patient, setPatient] = useState<string>(context?.patientId ?? "");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!realPatients) {
      void listPatientsForUi().then((result) => {
        if (result.ok) setRealPatients(result.patients, result.nextCursor);
      });
    }
  }, [realPatients, setRealPatients]);

  const amountMinor = useMemo(() => {
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const priceMinor = Math.round((Number(unitPrice) || 0) * 100);
    return qty * priceMinor;
  }, [quantity, unitPrice]);
  const taxMinor = useMemo(() => Math.round(amountMinor * taxRate), [amountMinor, taxRate]);
  const totalMinor = amountMinor + taxMinor;

  const serviceTypes = [
    { key: "Consultation", label: "Consultation", icon: Stethoscope, color: "bg-brand-50 text-brand-600" },
    { key: "Laboratory", label: "Laboratory", icon: FlaskConical, color: "bg-amber-50 text-amber-600" },
    { key: "Pharmacy", label: "Pharmacy", icon: Pill, color: "bg-emerald-50 text-emerald-600" },
    { key: "Dental", label: "Dental", icon: Smile, color: "bg-cyan-50 text-cyan-600" },
    { key: "Procedure", label: "Procedure", icon: Activity, color: "bg-violet-50 text-violet-600" },
    { key: "Room Charge", label: "Room Charge", icon: BedDouble, color: "bg-rose-50 text-rose-600" },
    { key: "Other", label: "Other Service", icon: FileText, color: "bg-muted text-muted-foreground" },
  ];

  const handleSubmit = async () => {
    if (pending) return;
    if (!patient) {
      pushToast({ title: "Select a patient", variant: "warning" });
      return;
    }
    if (!serviceType) {
      pushToast({ title: "Select service type", variant: "warning" });
      return;
    }
    if (!description.trim()) {
      pushToast({ title: "Enter a description", variant: "warning" });
      return;
    }
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const priceMinor = Math.round((Number(unitPrice) || 0) * 100);
    if (priceMinor <= 0) {
      pushToast({ title: "Unit price must be greater than 0", variant: "warning" });
      return;
    }

    setPending(true);
    const result = await createInvoiceForUi({
      patientId: patient,
      currency,
      taxMinor,
      status: "issued",
      lines: [{ description: description.trim(), quantity: qty, unitPriceMinor: priceMinor }],
    });
    setPending(false);

    if (!result.ok) {
      pushToast({ title: "Could not create the invoice", description: result.error, variant: "danger" });
      return;
    }

    const patientName = allPatients.find((entry) => entry.id === patient)?.name ?? "patient";
    bumpBillingVersion();
    logActivity({
      action: "Created invoice",
      category: "billing",
      details: `${patientName} — ${serviceType} — ${formatMoney({ amountMinor: totalMinor, currency })}`,
    });
    pushToast({
      title: "Invoice created",
      description: `${patientName} — ${formatMoney({ amountMinor: totalMinor, currency })}`,
      variant: "success",
    });
    closeModal();
  };

  return (
    <ModalShell title="Create Invoice" subtitle="Select a service type, then enter the line item" icon={FileText} iconClass="bg-brand-50 text-brand-600" size="lg" onClose={onClose}
      footer={<div className="flex items-center justify-between gap-4"><div className="text-sm"><span className="text-muted-foreground">Total: </span><span className="font-bold tabular-nums">{formatMoney({ amountMinor: totalMinor, currency })}</span></div><div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button className="bg-brand-600 hover:bg-brand-700" onClick={() => void handleSubmit()} disabled={pending || totalMinor <= 0}><FileText className="h-4 w-4 mr-1.5" />{pending ? "Creating..." : "Create Invoice"}</Button></div></div>}>
      <div className="space-y-4">
        {!serviceType ? (
          <div>
            <Label className="text-xs uppercase text-muted-foreground mb-2 block">Select Service Type</Label>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {serviceTypes.map((st) => (
                <button key={st.key} onClick={() => { setServiceType(st.key); setDescription(st.key === "Other" ? "" : st.label); }} className="flex flex-col items-center gap-2 p-4 rounded-xl border border-border hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                  <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", st.color)}><st.icon className="h-5 w-5" /></div>
                  <span className="text-sm font-medium">{st.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 p-2 rounded-lg bg-brand-50 border border-brand-200">
            <span className="text-xs font-medium text-brand-700">Service: {serviceType}</span>
            <button onClick={() => setServiceType("")} className="text-xs text-brand-600 hover:underline ml-auto">Change</button>
          </div>
        )}

        {serviceType && (
          <>
            <div><Label className="text-xs uppercase text-muted-foreground">Patient</Label><select value={patient} onChange={(e) => setPatient(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="">Select patient...</option>{allPatients.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.mrn})</option>)}</select></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label className="text-xs uppercase text-muted-foreground">Description</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Consultation fee" className="h-9 mt-1" /></div>
              <div><Label className="text-xs uppercase text-muted-foreground">Quantity</Label><Input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-9 mt-1" /></div>
              <div><Label className="text-xs uppercase text-muted-foreground">Unit Price ({currency})</Label><Input type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="h-9 mt-1" /></div>
            </div>
            {totalMinor > 0 && (
              <div className="p-3 rounded-lg bg-brand-50 border border-brand-200 flex items-center justify-between">
                <span className="text-sm text-brand-700">Total Amount:</span>
                <span className="text-lg font-bold text-brand-700 tabular-nums">{formatMoney({ amountMinor: totalMinor, currency })}</span>
              </div>
            )}
          </>
        )}
      </div>
    </ModalShell>
  );
}

// === New Lab Order Modal ===
function NewLabOrderModal({ onClose }: { onClose: () => void }) {
  const {
    closeModal,
    pushToast,
    logActivity,
    modalContext,
    realPatients,
    setRealPatients,
    bumpLabVersion,
  } = useAppStore();
  const context = modalContext as unknown as { patientId?: string; visitId?: string } | undefined;
  const allPatients = useAllPatients();
  const [orderFor, setOrderFor] = useState<"patient" | "walk-in">("patient");
  const [patient, setPatient] = useState<string>(context?.patientId ?? "");
  const [provider, setProvider] = useState("");
  const [providers, setProviders] = useState<{ id: string; name: string }[]>([]);
  const [priority, setPriority] = useState<LabOrderUi["priority"]>("routine");
  const [notes, setNotes] = useState("");
  const [tests, setTests] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<LabTestUi[]>([]);
  const [testQuery, setTestQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<{ id: string; name: string; phone: string }[]>([]);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  useEffect(() => {
    let active = true;

    if (!realPatients) {
      void listPatientsForUi().then((result) => {
        if (active && result.ok) setRealPatients(result.patients, result.nextCursor);
      });
    }

    void listLabProvidersForUi().then((result) => {
      if (active && result.ok) setProviders(result.providers);
    });

    void listLabTestsForUi().then((result) => {
      if (active && result.ok) setCatalog(result.tests);
    });

    return () => {
      active = false;
    };
  }, [realPatients, setRealPatients]);

  const filteredCatalog = useMemo(() => {
    const q = testQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (test) =>
        test.name.toLowerCase().includes(q) ||
        test.code.toLowerCase().includes(q) ||
        test.category.toLowerCase().includes(q),
    );
  }, [catalog, testQuery]);

  const addTest = (testId: string) => {
    if (!testId) return;
    setTests((prev) => (prev.includes(testId) ? prev : [...prev, testId]));
  };

  const removeTest = (testId: string) => {
    setTests((prev) => prev.filter((test) => test !== testId));
  };

  const testName = (testId: string) =>
    catalog.find((test) => test.id === testId)?.name ?? "Unknown test";

  const handleCustomerSearch = async () => {
    if (searchingCustomers) return;
    setSearchingCustomers(true);
    const result = await searchWalkInCustomersForUi({ query: customerQuery });
    setSearchingCustomers(false);

    if (!result.ok) {
      pushToast({ title: "Could not search customers", description: result.error, variant: "danger" });
      return;
    }
    setCustomerResults(result.customers);
  };

  const selectCustomer = (id: string) => {
    setCustomerId(id);
    const found = customerResults.find((customer) => customer.id === id);
    setCustomerName(found?.name ?? "");
    setCustomerPhone(found?.phone ?? "");
  };

  const handleSubmit = async () => {
    if (pending) return;
    if (tests.length === 0) {
      pushToast({ title: "Add at least one test", variant: "warning" });
      return;
    }

    if (orderFor === "walk-in") {
      if (!customerId && (!customerName.trim() || !customerPhone.trim())) {
        pushToast({
          title: "Enter the walk-in customer",
          description: "Add a name and phone, or select an existing customer.",
          variant: "warning",
        });
        return;
      }

      setPending(true);
      const result = await createWalkInLabOrderForUi({
        customerId: customerId || undefined,
        fullName: customerId ? undefined : customerName,
        phone: customerId ? undefined : customerPhone,
        customerNotes: customerNotes || undefined,
        providerId: provider || undefined,
        priority,
        notes: notes || undefined,
        testIds: tests,
      });
      setPending(false);

      if (!result.ok) {
        pushToast({ title: "Could not create the walk-in order", description: result.error, variant: "danger" });
        return;
      }

      const displayName = customerId
        ? customerName || "walk-in customer"
        : customerName.trim();
      bumpLabVersion();
      logActivity({
        action: "Created walk-in lab order",
        category: "lab",
        details: `${tests.length} test(s) for ${displayName}`,
      });
      pushToast({
        title: "Walk-in lab order placed",
        description: `${tests.length} test(s) for ${displayName}`,
        variant: "success",
      });
      closeModal();
      return;
    }

    if (!patient) {
      pushToast({ title: "Select a patient", variant: "warning" });
      return;
    }
    if (!provider) {
      pushToast({ title: "Select an ordering provider", variant: "warning" });
      return;
    }

    setPending(true);
    const result = await createLabOrderForUi({
      patientId: patient,
      providerId: provider,
      priority,
      notes: notes || undefined,
      testIds: tests,
      visitId: context?.visitId,
    });
    setPending(false);

    if (!result.ok) {
      pushToast({ title: "Could not create the lab order", description: result.error, variant: "danger" });
      return;
    }

    const patientName = allPatients.find((entry) => entry.id === patient)?.name ?? "patient";
    bumpLabVersion();
    logActivity({
      action: "Created lab order",
      category: "lab",
      details: `${tests.length} test(s) for ${patientName}`,
    });
    pushToast({
      title: "Lab order placed",
      description: `${tests.length} test(s) for ${patientName}`,
      variant: "success",
    });
    closeModal();
  };

  return (
    <ModalShell title="New Lab Order" subtitle={orderFor === "walk-in" ? "Create a lab order for a walk-in customer" : "Order lab tests for a patient"} icon={FlaskConical} iconClass="bg-violet-50 text-violet-600" size="lg" onClose={onClose}
      footer={<div className="flex items-center justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button className="bg-brand-600 hover:bg-brand-700" onClick={() => void handleSubmit()} disabled={pending}><FlaskConical className="h-4 w-4 mr-1.5" />{pending ? "Placing..." : "Place Lab Order"}</Button></div>}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <Label className="text-xs uppercase text-muted-foreground">Order for</Label>
          <select
            value={orderFor}
            onChange={(e) => setOrderFor(e.target.value as "patient" | "walk-in")}
            className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"
          >
            <option value="patient">Registered patient</option>
            <option value="walk-in">Walk-in customer</option>
          </select>
        </div>

        {orderFor === "patient" ? (
          <>
            <div><Label className="text-xs uppercase text-muted-foreground">Patient</Label><select value={patient} onChange={(e) => setPatient(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="">Select...</option>{allPatients.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.mrn})</option>)}</select></div>
            <div><Label className="text-xs uppercase text-muted-foreground">Ordering Provider</Label><select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="">Select...</option>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          </>
        ) : (
          <>
            <div className="md:col-span-2 space-y-2">
              <Label className="text-xs uppercase text-muted-foreground">Walk-in customer</Label>
              <div className="flex gap-2">
                <Input
                  value={customerQuery}
                  onChange={(e) => setCustomerQuery(e.target.value)}
                  placeholder="Search by name or phone..."
                  className="h-9"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 shrink-0"
                  onClick={() => void handleCustomerSearch()}
                  disabled={searchingCustomers}
                >
                  <Search className="h-4 w-4 mr-1.5" />
                  {searchingCustomers ? "Searching..." : "Search"}
                </Button>
              </div>
              {customerResults.length > 0 && (
                <select
                  value={customerId}
                  onChange={(e) => selectCustomer(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-card text-sm"
                >
                  <option value="">Create a new customer</option>
                  {customerResults.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name} - {customer.phone}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {customerId ? (
              <div className="md:col-span-2 rounded-lg border border-brand-200 bg-brand-50 p-3">
                <p className="text-sm font-medium text-brand-700">{customerName}</p>
                <p className="mt-0.5 text-xs text-brand-600">{customerPhone}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-1 h-7 px-2 text-xs"
                  onClick={() => selectCustomer("")}
                >
                  Use a new customer
                </Button>
              </div>
            ) : (
              <>
                <div><Label className="text-xs uppercase text-muted-foreground">Full name</Label><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name" className="h-9 mt-1" /></div>
                <div><Label className="text-xs uppercase text-muted-foreground">Phone</Label><Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Phone number" className="h-9 mt-1" /></div>
                <div className="md:col-span-2"><Label className="text-xs uppercase text-muted-foreground">Customer notes</Label><Textarea value={customerNotes} onChange={(e) => setCustomerNotes(e.target.value)} placeholder="Optional identification or contact notes" className="mt-1 min-h-[64px]" /></div>
              </>
            )}

            <div className="md:col-span-2">
              <Label className="text-xs uppercase text-muted-foreground">Referring provider (optional)</Label>
              <select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm">
                <option value="">No referring provider</option>
                {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </>
        )}

        <div><Label className="text-xs uppercase text-muted-foreground">Priority</Label><select value={priority} onChange={(e) => setPriority(e.target.value as LabOrderUi["priority"])} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="stat">STAT</option></select></div>
        <div className="md:col-span-2"><Label className="text-xs uppercase text-muted-foreground">Clinical note</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note for the laboratory" className="mt-1 min-h-[64px]" /></div>
        <div className="md:col-span-2">
          <Label className="text-xs uppercase text-muted-foreground">Tests</Label>
          {catalog.length === 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">
              No tests in the catalog yet. Add tests in the Laboratory catalog tab first.
            </p>
          ) : (
            <>
              <div className="flex gap-2 mt-1">
                <Input
                  value={testQuery}
                  onChange={(e) => setTestQuery(e.target.value)}
                  placeholder="Search test catalog..."
                  className="h-9"
                />
                <select
                  value=""
                  onChange={(e) => addTest(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-border bg-card text-sm min-w-[220px]"
                >
                  <option value="">Select a test...</option>
                  {filteredCatalog.map((test) => (
                    <option key={test.id} value={test.id} disabled={tests.includes(test.id)}>
                      {test.name} ({test.code})
                    </option>
                  ))}
                </select>
              </div>
              {tests.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tests.map((testId) => (
                    <span key={testId} className="inline-flex items-center gap-1 rounded-md border border-brand-200 bg-brand-50 px-2 py-1 text-xs text-brand-700">
                      {testName(testId)}
                      <button type="button" onClick={() => removeTest(testId)} className="text-brand-500 hover:text-brand-700"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

// === Lab Result Viewer ===
type LabResultDraft = { result: string; flagOverride: "" | LabFlag; overrideReason: string };

function LabResultModal({ onClose }: { onClose: () => void }) {
  const { closeModal, pushToast, logActivity, modalContext, bumpLabVersion } = useAppStore();
  const context = modalContext as unknown as
    | { order?: LabOrderUi; canCreate?: boolean; canVerify?: boolean }
    | undefined;
  const order = context?.order;
  const canCreate = context?.canCreate ?? false;
  const canVerify = context?.canVerify ?? false;
  const [drafts, setDrafts] = useState<Record<string, LabResultDraft>>(() => {
    const next: Record<string, LabResultDraft> = {};
    for (const test of order?.tests ?? []) {
      next[test.id] = {
        result: test.resultValue ?? "",
        flagOverride: "",
        overrideReason: "",
      };
    }
    return next;
  });
  const [pending, setPending] = useState<"save" | "verify" | null>(null);

  if (!order) {
    return <ModalShell title="Lab Result" subtitle="No order selected" icon={FlaskConical} iconClass="bg-violet-50 text-violet-600" onClose={onClose} footer={<Button variant="outline" onClick={onClose}>Close</Button>}><p className="text-sm text-muted-foreground">No lab order selected.</p></ModalShell>;
  }

  const updateDraft = (id: string, patch: Partial<LabResultDraft>) => {
    setDrafts((prev) => {
      const current = prev[id] ?? { result: "", flagOverride: "" as const, overrideReason: "" };
      return { ...prev, [id]: { ...current, ...patch } };
    });
  };

  const buildRows = () =>
    order.tests
      .map((test) => {
        const draft = drafts[test.id];
        if (!draft || !draft.result.trim()) return null;
        return {
          itemId: test.id,
          resultValue: draft.result.trim(),
          flagOverride: draft.flagOverride || undefined,
          overrideReason: draft.overrideReason.trim() || undefined,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

  const saveResults = async (): Promise<{ itemId: string; flag: LabFlag }[] | null> => {
    const rows = buildRows();
    if (rows.length === 0) {
      pushToast({ title: "Enter at least one result", variant: "warning" });
      return null;
    }

    const result = await saveLabResultsForUi({ orderId: order.id, results: rows });
    if (!result.ok) {
      pushToast({ title: "Could not save results", description: result.error, variant: "danger" });
      return null;
    }

    bumpLabVersion();
    logActivity({ action: "Saved lab results", category: "lab", details: `${order.number} — ${result.saved} test(s)` });
    pushToast({ title: "Results saved", description: `${result.saved} test(s)`, variant: "success" });
    return result.results;
  };

  const handleSave = async () => {
    if (pending) return;
    setPending("save");
    await saveResults();
    setPending(null);
  };

  const handleVerify = async () => {
    if (pending) return;
    setPending("verify");
    const saved = await saveResults();
    if (!saved) {
      setPending(null);
      return;
    }

    const verified = await verifyLabOrderForUi({ orderId: order.id });
    setPending(null);
    if (!verified.ok) {
      pushToast({ title: "Results saved, verification failed", description: verified.error, variant: "warning" });
      return;
    }

    bumpLabVersion();
    logActivity({ action: "Verified lab results", category: "lab", details: `${order.number} — ${verified.verified} test(s)` });
    pushToast({ title: "Results verified", description: `${verified.verified} test(s) verified`, variant: "success" });
    printLabReport({
      number: order.number,
      patientName: order.patientName,
      mrn: order.mrn || order.customerPhone || "Walk-in",
      date: new Date().toISOString(),
      orderedBy: order.orderedBy,
      tests: order.tests.map((test) => {
        const draft = drafts[test.id];
        const flag = saved.find((row) => row.itemId === test.id)?.flag;
        return {
          name: test.name,
          result: draft?.result.trim() || "Pending",
          range: test.referenceRange ?? "—",
          flag: flag === "low" ? "low" : flag && flag !== "normal" ? "high" : "normal",
        };
      }),
    });
    closeModal();
  };

  return (
    <ModalShell title="Lab Results" subtitle={`${order.number} — ${order.patientName}`} icon={FlaskConical} iconClass="bg-violet-50 text-violet-600" size="lg" onClose={onClose}
      footer={<div className="flex items-center justify-end gap-2"><Button variant="outline" onClick={onClose}>Close</Button>{canCreate && <Button variant="outline" onClick={() => void handleSave()} disabled={pending !== null}>{pending === "save" ? "Saving..." : "Save Results"}</Button>}{canCreate && canVerify && <Button className="bg-brand-600 hover:bg-brand-700" onClick={() => void handleVerify()} disabled={pending !== null}><CheckCircle2 className="h-4 w-4 mr-1.5" />{pending === "verify" ? "Verifying..." : "Save & Verify"}</Button>}</div>}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><span className="text-muted-foreground text-xs">Patient:</span> <span className="font-medium">{order.patientName}</span></div>
          <div><span className="text-muted-foreground text-xs">MRN:</span> <span className="font-mono">{order.mrn || order.customerPhone || "Walk-in"}</span></div>
          <div><span className="text-muted-foreground text-xs">Ordered by:</span> <span className="font-medium">{order.orderedBy}</span></div>
          <div><span className="text-muted-foreground text-xs">Priority:</span> <span className="font-medium uppercase">{order.priority}</span></div>
        </div>
        {order.tests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tests on this order.</p>
        ) : (
          <div className="space-y-2">
            {order.tests.map((test) => {
              const draft = drafts[test.id] ?? { result: "", flagOverride: "" as const, overrideReason: "" };
              return (
                <div key={test.id} className="grid grid-cols-12 gap-2 items-center p-2 rounded-md border border-border bg-card">
                  <div className="col-span-4">
                    <p className="text-sm font-medium">{test.name}</p>
                    {test.referenceRange && (
                      <p className="text-[11px] text-muted-foreground">Ref: {test.referenceRange}</p>
                    )}
                  </div>
                  <div className="col-span-5"><Input placeholder="Result" value={draft.result} onChange={(e) => updateDraft(test.id, { result: e.target.value })} className="h-8 text-xs" /></div>
                  <div className="col-span-3 text-[11px] text-muted-foreground">
                    Flag is calculated from the reference range on save.
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

function NewPatientModal({ onClose }: { onClose: () => void }) {
  const { closeModal, pushToast, bumpPatientsVersion } = useAppStore();
  const [name, setName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<"M" | "F">("M");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [bloodType, setBloodType] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim()) { pushToast({ title: "Name is required", variant: "warning" }); return; }
    if (!phone.trim()) { pushToast({ title: "Phone is required", variant: "warning" }); return; }
    setPending(true);
    const result = await createPatientForUi({
      fullName: name.trim(),
      sex: gender === "M" ? "male" : "female",
      dateOfBirth,
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      bloodGroup: bloodType,
      notes: "",
    });
    setPending(false);
    if (!result.ok) {
      pushToast({ title: "Could not register patient", description: result.error, variant: "danger" });
      return;
    }
    bumpPatientsVersion();
    pushToast({ title: "Patient Registered ✓", description: `${name.trim()} added to the registry`, variant: "success" });
    closeModal();
  };

  return (
    <ModalShell title="Register New Patient" subtitle="Add a new patient" icon={User} onClose={onClose}
      footer={<SubmitFooter onClose={closeModal} onSubmit={handleSubmit} label={pending ? "Registering..." : "Register Patient"} icon={CheckCircle2} disabled={pending} />}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="col-span-2"><Label className="text-xs uppercase text-muted-foreground">Full Name *</Label><Input value={name} onChange={(e) => setName(e.target.value)} className="h-9 mt-1" autoFocus /></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Date of Birth</Label><Input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="h-9 mt-1" /></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Gender</Label><select value={gender} onChange={(e) => setGender(e.target.value as "M" | "F")} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="M">Male</option><option value="F">Female</option></select></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Phone *</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 mt-1" /></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 mt-1" /></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Blood Type</Label><select value={bloodType} onChange={(e) => setBloodType(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="">Unknown</option><option>O+</option><option>O-</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option></select></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Address</Label><Input value={address} onChange={(e) => setAddress(e.target.value)} className="h-9 mt-1" /></div>
      </div>
    </ModalShell>
  );
}

function NewAppointmentModal({ onClose }: { onClose: () => void }) {
  const { closeModal, pushToast, modalContext, bumpAppointmentsVersion } = useAppStore();
  const allPatients = useAllPatients();
  const [patient, setPatient] = useState<string>(modalContext?.patientId ?? "");
  const [providers, setProviders] = useState<{ id: string; name: string; specialty: string }[]>([]);
  const [doctor, setDoctor] = useState("");
  const today = new Date();
  const [date, setDate] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
  );
  const [time, setTime] = useState("09:00");
  const [reason, setReason] = useState("");
  const [type, setType] = useState<"new" | "follow-up" | "emergency">("new");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    listProvidersForUi()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setProviders(result.providers);
        } else {
          pushToast({ title: "Could not load providers", description: result.error, variant: "danger" });
        }
      })
      .catch(() => {
        if (active) {
          pushToast({ title: "Could not load providers", description: "Check your connection and try again.", variant: "danger" });
        }
      });
    return () => {
      active = false;
    };
  }, [pushToast]);

  const handleSubmit = async () => {
    const p = allPatients.find((x) => x.id === patient);
    if (!p) { pushToast({ title: "Select patient", variant: "warning" }); return; }
    if (!doctor) { pushToast({ title: "Select a provider", variant: "warning" }); return; }
    if (!date || !time) { pushToast({ title: "Date and time are required", variant: "warning" }); return; }
    const startsAt = new Date(`${date}T${time}:00`);
    const endsAt = new Date(startsAt.getTime() + 30 * 60_000);
    setPending(true);
    const result = await createAppointmentForUi({
      patientId: p.id,
      providerId: doctor,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      type,
      reason: reason.trim() || "General consultation",
      notes: "",
    });
    setPending(false);
    if (!result.ok) {
      pushToast({ title: "Could not book appointment", description: result.error, variant: "danger" });
      return;
    }
    bumpAppointmentsVersion();
    pushToast({ title: "Appointment Booked ✓", description: `${p.name} on ${date} at ${time}`, variant: "success" });
    closeModal();
  };

  return (
    <ModalShell title="Book Appointment" subtitle="Schedule a new appointment" icon={Calendar} onClose={onClose}
      footer={<SubmitFooter onClose={closeModal} onSubmit={handleSubmit} label={pending ? "Booking..." : "Book Appointment"} icon={Calendar} disabled={pending} />}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="col-span-2"><Label className="text-xs uppercase text-muted-foreground">Patient</Label><select value={patient} onChange={(e) => setPatient(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="">Select...</option>{allPatients.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.mrn})</option>)}</select></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Doctor</Label><select value={doctor} onChange={(e) => setDoctor(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="">Select...</option>{providers.map((d) => <option key={d.id} value={d.id}>{d.name} — {d.specialty}</option>)}</select></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Type</Label><select value={type} onChange={(e) => setType(e.target.value as "new" | "follow-up" | "emergency")} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="new">New Visit</option><option value="follow-up">Follow-up</option><option value="emergency">Emergency</option></select></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 mt-1" /></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Time</Label><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-9 mt-1" /></div>
        <div className="col-span-2"><Label className="text-xs uppercase text-muted-foreground">Reason</Label><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., Routine check-up" className="h-9 mt-1" /></div>
      </div>
    </ModalShell>
  );
}

function NewNoteModal({ onClose }: { onClose: () => void }) {
  const { closeModal, pushToast, modalContext, bumpOpdVersion } = useAppStore();
  const allPatients = useAllPatients();
  const [patient, setPatient] = useState<string>(modalContext?.patientId ?? "");
  const [visitId] = useState<string | undefined>(modalContext?.visitId);
  const [noteType, setNoteType] = useState<"consultation" | "progress" | "procedure" | "discharge">("progress");
  const [content, setContent] = useState("");
  const [pending, setPending] = useState(false);

  const noteTypes = [
    { key: "consultation", label: "Consultation" },
    { key: "progress", label: "Progress" },
    { key: "procedure", label: "Procedure" },
    { key: "discharge", label: "Discharge" },
  ] as const;

  const handleSubmit = async () => {
    if (pending) return;
    const p = allPatients.find((x) => x.id === patient);
    if (!p) { pushToast({ title: "Select a patient", variant: "warning" }); return; }
    if (!visitId) { pushToast({ title: "No active visit", description: "Open the note from the patient's current visit.", variant: "warning" }); return; }
    if (!content.trim()) { pushToast({ title: "Note content is required", variant: "warning" }); return; }

    const label = noteTypes.find((type) => type.key === noteType)?.label ?? "Clinical";
    setPending(true);
    const result = await createEmrNoteAction({
      visitId,
      noteType,
      title: `${label} note`,
      content: content.trim(),
      isConfidential: false,
    });
    setPending(false);

    if (!result.ok) {
      pushToast({ title: "Could not save the note", description: result.error, variant: "danger" });
      return;
    }

    bumpOpdVersion();
    pushToast({ title: "Clinical note saved", description: `${label} note saved for ${p.name}`, variant: "success" });
    closeModal();
  };

  return (
    <ModalShell title="Write Clinical Note" subtitle="Document patient encounter" icon={FileText} onClose={onClose} size="lg"
      footer={<SubmitFooter onClose={closeModal} onSubmit={handleSubmit} label={pending ? "Saving..." : "Save Note"} icon={CheckCircle2} disabled={pending || !visitId} />}>
      <div className="space-y-4">
        <div><Label className="text-xs uppercase text-muted-foreground">Patient</Label><select value={patient} onChange={(e) => setPatient(e.target.value)} className="w-full h-9 mt-1 px-3 rounded-lg border border-border bg-card text-sm"><option value="">Select...</option>{allPatients.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.mrn})</option>)}</select></div>
        {!visitId && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Open this note from an active OPD visit so it can be linked to the encounter.</div>}
        <div><Label className="text-xs uppercase text-muted-foreground">Note Type</Label><div className="flex flex-wrap gap-1.5 mt-1">{noteTypes.map((type) => <button key={type.key} onClick={() => setNoteType(type.key)} className={cn("px-3 py-1.5 rounded-lg text-xs font-medium border", noteType === type.key ? "bg-brand-50 text-brand-700 border-brand-300" : "border-border")}>{type.label}</button>)}</div></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Note Content</Label><Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={8} className="mt-1" placeholder="Write the clinical note here..." /></div>
      </div>
    </ModalShell>
  );
}

// === Collect Payment Modal ===
const PAYMENT_METHODS = [
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "transfer", label: "Bank Transfer", icon: Wallet },
] as const;

type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

function CollectPaymentModal({ onClose }: { onClose: () => void }) {
  const { closeModal, pushToast, logActivity, bumpBillingVersion, modalContext } = useAppStore();
  const context = modalContext as unknown as { invoice?: InvoiceUi; canCreate?: boolean } | undefined;
  const invoice = context?.invoice;
  const canCreate = context?.canCreate ?? false;
  const [amount, setAmount] = useState(invoice ? (invoice.balanceMinor / 100).toFixed(2) : "");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [pending, setPending] = useState(false);

  if (!invoice) {
    return <ModalShell title="Collect Payment" subtitle="No invoice selected" icon={DollarSign} iconClass="bg-emerald-50 text-emerald-600" onClose={onClose} footer={<Button variant="outline" onClick={onClose}>Close</Button>}><p className="text-sm text-muted-foreground">No invoice selected.</p></ModalShell>;
  }

  const handleSubmit = async () => {
    if (pending || !canCreate) return;
    const amountMajor = Number(amount);
    if (!amountMajor || amountMajor <= 0) { pushToast({ title: "Enter a valid amount", variant: "warning" }); return; }
    const amountMinor = Math.round(amountMajor * 100);
    if (amountMinor > invoice.balanceMinor) {
      pushToast({ title: "Amount exceeds balance", description: `Balance is ${formatMoney({ amountMinor: invoice.balanceMinor, currency: invoice.currency })}`, variant: "warning" });
      return;
    }

    setPending(true);
    const result = await recordPaymentForUi({
      invoiceId: invoice.id,
      amountMinor,
      paymentMethod: method,
      reference: reference.trim(),
    });
    setPending(false);

    if (!result.ok) {
      pushToast({ title: "Could not collect payment", description: result.error, variant: "danger" });
      return;
    }

    bumpBillingVersion();
    logActivity({ action: "Collected payment", category: "billing", details: `${invoice.number} — ${formatMoney({ amountMinor, currency: invoice.currency })} via ${method}` });
    pushToast({ title: "Payment Collected", description: `${formatMoney({ amountMinor, currency: invoice.currency })} for ${invoice.number} via ${method}`, variant: "success" });
    closeModal();
  };

  return (
    <ModalShell title="Collect Payment" subtitle={`${invoice.number} — ${invoice.patientName}`} icon={DollarSign} iconClass="bg-emerald-50 text-emerald-600" onClose={onClose}
      footer={<div className="flex items-center justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => void handleSubmit()} disabled={pending || !canCreate}><DollarSign className="h-4 w-4 mr-1.5" />{pending ? "Collecting..." : "Collect Payment"}</Button></div>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-accent/30 border border-border text-sm">
          <div><p className="text-[10px] uppercase text-muted-foreground">Total</p><p className="font-bold tabular-nums">{formatMoney({ amountMinor: invoice.totalMinor, currency: invoice.currency })}</p></div>
          <div><p className="text-[10px] uppercase text-muted-foreground">Paid</p><p className="font-bold tabular-nums text-emerald-600">{formatMoney({ amountMinor: invoice.paidMinor, currency: invoice.currency })}</p></div>
          <div><p className="text-[10px] uppercase text-muted-foreground">Balance</p><p className="font-bold tabular-nums text-rose-600">{formatMoney({ amountMinor: invoice.balanceMinor, currency: invoice.currency })}</p></div>
        </div>
        <div><Label className="text-xs uppercase text-muted-foreground">Amount to Collect ({invoice.currency})</Label><Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 mt-1" autoFocus /></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Payment Method</Label><div className="grid grid-cols-4 gap-1.5 mt-1">{PAYMENT_METHODS.map((option) => { const Icon = option.icon; return <button key={option.value} onClick={() => setMethod(option.value)} className={cn("flex flex-col items-center gap-1 p-2 rounded-lg border text-xs font-medium", method === option.value ? "border-brand-400 bg-brand-50 text-brand-700" : "border-border")}><Icon className="h-4 w-4" />{option.label}</button>; })}</div></div>
        <div><Label className="text-xs uppercase text-muted-foreground">Reference (optional)</Label><Input value={reference} onChange={(e) => setReference(e.target.value)} className="h-9 mt-1" placeholder="Receipt or transaction reference" /></div>
      </div>
    </ModalShell>
  );
}

