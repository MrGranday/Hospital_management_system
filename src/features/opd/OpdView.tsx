"use client";

import { useState, useTransition } from "react";

import { useAutoRefresh } from "@/lib/hooks/use-auto-refresh";
import {
  addAllergyAction,
  loadOpdVisitAction,
  requestAdmissionAction,
  saveAdmissionDischargeNoteAction,
  saveCheckupAction,
  submitLabOrderAction,
  submitPrescriptionAction,
} from "@/app/app/opd-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PrescriptionSettingsCard } from "@/features/opd/PrescriptionSettingsCard";
import { useMessageToast } from "@/lib/notify";
import type { OpdPageData, OpdVisitDetail } from "@/server/hospital/opd";

type RxDraftItem = {
  medicineId: string | null;
  medicineName: string;
  dose: string;
  frequency: string;
  days: number;
  quantity: number;
  instruction: string;
};

export function OpdView({ initial }: { initial: OpdPageData }) {
  useAutoRefresh();
  const [tab, setTab] = useState<"mine" | "all">("mine");
  const [selectedVisit, setSelectedVisit] = useState<OpdVisitDetail | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);

  // Allergy input
  const [allergyText, setAllergyText] = useState("");
  const [dischargeNote, setDischargeNote] = useState("");

  // Prescription builder state
  const [medSearch, setMedSearch] = useState("");
  const [selectedMed, setSelectedMed] = useState<OpdPageData["medicines"][number] | null>(null);
  const [freeMedName, setFreeMedName] = useState("");
  const [dose, setDose] = useState("1 tab");
  const [morning, setMorning] = useState(true);
  const [noon, setNoon] = useState(false);
  const [night, setNight] = useState(true);
  const [mealTiming, setMealTiming] = useState<"After food" | "Before food">("After food");
  const [days, setDays] = useState(5);
  const [quantity, setQuantity] = useState(10);
  const [rxDraft, setRxDraft] = useState<RxDraftItem[]>([]);

  // Lab test selector state
  const [testSearch, setTestSearch] = useState("");
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);

  const visibleQueue =
    tab === "mine" ? initial.queue.filter((q) => q.isMyPatient) : initial.queue;

  function openVisit(visitId: string, preserveMessage = false) {
    if (!preserveMessage) setMessage(null);
    startTransition(async () => {
      const detail = await loadOpdVisitAction(visitId);
      setSelectedVisit(detail);
      setDischargeNote(detail?.admission?.dischargeNote ?? "");
      setRxDraft([]);
      setSelectedTestIds([]);
    });
  }

  function buildFrequencyLabel() {
    const parts = [
      morning ? "Morning" : null,
      noon ? "Noon" : null,
      night ? "Night" : null,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(" + ") : "As directed";
  }

  const filteredMeds = initial.medicines.filter((m) =>
    `${m.brand_name} ${m.generic_name}`.toLowerCase().includes(medSearch.toLowerCase()),
  );
  const filteredTests = initial.labTests.filter((t) =>
    t.name.toLowerCase().includes(testSearch.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doctor OPD"
        description="Select a patient to record checkup, write prescription, or order lab tests."
        actions={
          <div className="inline-flex rounded-lg border border-border bg-muted/60 p-1 gap-1">
            <Button
              type="button"
              size="sm"
              variant={tab === "mine" ? "default" : "ghost"}
              onClick={() => setTab("mine")}
            >
              My Patients ({initial.queue.filter((q) => q.isMyPatient).length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tab === "all" ? "default" : "ghost"}
              onClick={() => setTab("all")}
            >
              All Present Patients ({initial.queue.length})
            </Button>
          </div>
        }
      />

      <PrescriptionSettingsCard initial={initial.prescriptionSettings} />

      {message ? (
        <div
          role="alert"
          className={`rounded-md border p-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {message.text}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Queue Column */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Waiting & Active</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {visibleQueue.length === 0 ? (
              <p className="text-sm text-muted-foreground">No patients in this list.</p>
            ) : (
              visibleQueue.map((q) => (
                <button
                  key={q.visitId}
                  type="button"
                  onClick={() => openVisit(q.visitId)}
                  className={`w-full rounded-md border p-3 text-left text-sm transition-colors ${
                    selectedVisit?.visitId === q.visitId
                      ? "border-primary bg-primary/10"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{q.patientName}</span>
                    {q.tokenNumber ? (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono">
                        #{q.tokenNumber}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {q.mrn} · {q.ageYears}y {q.sex} · {q.visitType.toUpperCase()} ·{" "}
                    <span className={q.feePaid ? "text-emerald-700" : "text-amber-700"}>
                      {q.feePaid ? "Fee Paid" : "Unpaid"}
                    </span>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Doctor Workspace */}
        <div className="lg:col-span-2 space-y-6">
          {!selectedVisit ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                Select a patient from the queue to start consultation.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Patient Header & Allergies */}
              <Card>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold">
                        {selectedVisit.patientName}{" "}
                        {selectedVisit.fatherName
                          ? `(Father: ${selectedVisit.fatherName})`
                          : ""}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        ID: {selectedVisit.mrn} · Age: {selectedVisit.ageYears} ·{" "}
                        {selectedVisit.sex} · {selectedVisit.visitType.toUpperCase()}
                      </p>
                    </div>
                    {initial.hasIpd ? (
                      selectedVisit.visitType === "ipd" ? (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                          Admission Requested
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => {
                            setMessage(null);
                            startTransition(async () => {
                              const res = await requestAdmissionAction(selectedVisit.visitId);
                              if (!res.ok) {
                                setMessage({ type: "err", text: res.error });
                              } else {
                                  setMessage({
                                    type: "ok",
                                    text: "Admission requested. Ward staff can assign a bed.",
                                  });
                                  openVisit(selectedVisit.visitId, true);
                              }
                            });
                          }}
                        >
                          Request Admission
                        </Button>
                      )
                    ) : null}
                  </div>

                  <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
                    <div className="font-semibold text-amber-900">
                      Allergies:{" "}
                      {selectedVisit.allergies.length === 0
                        ? "None recorded"
                        : selectedVisit.allergies.map((a) => a.allergy).join(", ")}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <Input
                        value={allergyText}
                        onChange={(e) => setAllergyText(e.target.value)}
                        placeholder="Add allergy (e.g. Penicillin)..."
                        className="bg-white h-8 text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending || !allergyText.trim()}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await addAllergyAction(
                              selectedVisit.patientId,
                              allergyText,
                            );
                            if (res.ok) {
                              setAllergyText("");
                              openVisit(selectedVisit.visitId);
                            }
                          });
                        }}
                      >
                        Add Allergy
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {selectedVisit.admission ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Inpatient Discharge Note</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Textarea
                      value={dischargeNote}
                      onChange={(e) => setDischargeNote(e.target.value)}
                      rows={2}
                      placeholder="Discharge diagnosis and instructions..."
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() => {
                        setMessage(null);
                        startTransition(async () => {
                          const admissionId = selectedVisit.admission!.id;
                          const res = await saveAdmissionDischargeNoteAction(
                            admissionId,
                            dischargeNote,
                          );
                          if (!res.ok) {
                            setMessage({ type: "err", text: res.error });
                          } else {
                            setMessage({ type: "ok", text: "Discharge note saved." });
                          }
                        });
                      }}
                    >
                      Save Discharge Note
                    </Button>
                  </CardContent>
                </Card>
              ) : null}

              {/* Checkup Form */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Checkup Form</CardTitle>
                </CardHeader>
                <CardContent>
                  <form
                    action={(fd) => {
                      setMessage(null);
                      startTransition(async () => {
                        const res = await saveCheckupAction(fd);
                        if (!res.ok) setMessage({ type: "err", text: res.error });
                          else {
                            setMessage({ type: "ok", text: "Checkup saved." });
                            openVisit(selectedVisit.visitId, true);
                          }
                      });
                    }}
                    className="space-y-3"
                  >
                    <input type="hidden" name="visitId" value={selectedVisit.visitId} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="complaint">Chief Complaint (C/O)</Label>
                        <Input
                          id="complaint"
                          name="complaint"
                          defaultValue={selectedVisit.checkup?.complaint ?? ""}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="history">History</Label>
                        <Input
                          id="history"
                          name="history"
                          defaultValue={selectedVisit.checkup?.history ?? ""}
                        />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="space-y-1">
                        <Label htmlFor="bp">BP</Label>
                        <Input
                          id="bp"
                          name="bp"
                          defaultValue={selectedVisit.checkup?.bp ?? ""}
                          placeholder="120/80"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="pulse">Pulse</Label>
                        <Input
                          id="pulse"
                          name="pulse"
                          defaultValue={selectedVisit.checkup?.pulse ?? ""}
                          placeholder="78"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="temperature">Temperature</Label>
                        <Input
                          id="temperature"
                          name="temperature"
                          defaultValue={selectedVisit.checkup?.temperature ?? ""}
                          placeholder="37 C"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="weight">Weight</Label>
                        <Input
                          id="weight"
                          name="weight"
                          defaultValue={selectedVisit.checkup?.weight ?? ""}
                          placeholder="68 kg"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="examination">Examination</Label>
                      <Input
                        id="examination"
                        name="examination"
                        defaultValue={selectedVisit.checkup?.examination ?? ""}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="diagnosis">Diagnosis</Label>
                      <Input
                        id="diagnosis"
                        name="diagnosis"
                        defaultValue={selectedVisit.checkup?.diagnosis ?? ""}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="plan">Advice / Plan</Label>
                        <Textarea
                          id="plan"
                          name="plan"
                          rows={2}
                          defaultValue={selectedVisit.checkup?.plan ?? ""}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="followUpDate">Follow-up Date</Label>
                        <Input
                          id="followUpDate"
                          name="followUpDate"
                          type="date"
                          defaultValue={selectedVisit.checkup?.follow_up_date ?? ""}
                        />
                      </div>
                    </div>
                    <Button type="submit" disabled={pending}>
                      Save Checkup
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Prescription Builder */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">Write Prescription</CardTitle>
                  {selectedVisit.prescriptions[0] ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const rxId = selectedVisit.prescriptions[0]?.id;
                        if (rxId) window.open(`/app/print/prescription/${rxId}`, "_blank");
                      }}
                    >
                      Print Latest Rx
                    </Button>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Medicine (search catalog or type custom)</Label>
                    <Input
                      value={medSearch}
                      onChange={(e) => setMedSearch(e.target.value)}
                      placeholder="Search medicine..."
                    />
                    {medSearch ? (
                      <div className="max-h-32 overflow-y-auto space-y-1">
                        {filteredMeds.slice(0, 6).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSelectedMed(m);
                              setFreeMedName(`${m.brand_name} ${m.strength}`.trim());
                              setMedSearch("");
                            }}
                            className="w-full rounded border border-border p-2 text-left text-xs hover:bg-muted"
                          >
                            <strong>{m.brand_name}</strong> ({m.generic_name}) {m.form}{" "}
                            {m.strength} — {m.sale_price_minor} AFN
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <Input
                      value={freeMedName}
                      onChange={(e) => {
                        setFreeMedName(e.target.value);
                        if (selectedMed && !e.target.value.startsWith(selectedMed.brand_name)) {
                          setSelectedMed(null);
                        }
                      }}
                      placeholder="Selected medicine name..."
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Dose</Label>
                      <Input value={dose} onChange={(e) => setDose(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Days</Label>
                      <Input
                        type="number"
                        min={1}
                        value={days}
                        onChange={(e) => setDays(Number(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Qty</Label>
                      <Input
                        type="number"
                        min={1}
                        value={quantity}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Frequency & Meal Timing</Label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={morning ? "default" : "outline"}
                        onClick={() => setMorning(!morning)}
                      >
                        Morning
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={noon ? "default" : "outline"}
                        onClick={() => setNoon(!noon)}
                      >
                        Noon
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={night ? "default" : "outline"}
                        onClick={() => setNight(!night)}
                      >
                        Night
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={mealTiming === "After food" ? "default" : "outline"}
                        onClick={() => setMealTiming("After food")}
                      >
                        After food
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={mealTiming === "Before food" ? "default" : "outline"}
                        onClick={() => setMealTiming("Before food")}
                      >
                        Before food
                      </Button>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={!freeMedName.trim()}
                    onClick={() => {
                      setRxDraft((prev) => [
                        ...prev,
                        {
                          medicineId: selectedMed?.id ?? null,
                          medicineName: freeMedName.trim(),
                          dose,
                          frequency: buildFrequencyLabel(),
                          days,
                          quantity,
                          instruction: mealTiming,
                        },
                      ]);
                      setSelectedMed(null);
                      setFreeMedName("");
                    }}
                  >
                    + Add to Prescription
                  </Button>

                  {rxDraft.length > 0 ? (
                    <div className="space-y-2 border-t border-border pt-3">
                      {rxDraft.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded border border-border p-2 text-xs"
                        >
                          <span>
                            <strong>{item.medicineName}</strong> — {item.dose}, {item.frequency},{" "}
                            {item.days}d (Qty {item.quantity}) · {item.instruction}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setRxDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      ))}

                      <Button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          setMessage(null);
                          startTransition(async () => {
                            const res = await submitPrescriptionAction({
                              visitId: selectedVisit.visitId,
                              patientId: selectedVisit.patientId,
                              items: rxDraft,
                            });
                            if (!res.ok) setMessage({ type: "err", text: res.error });
                            else {
                              setMessage({
                                type: "ok",
                                text: `Prescription saved. Bill ${res.billNo} sent to cashier.`,
                              });
                                setRxDraft([]);
                                openVisit(selectedVisit.visitId, true);
                            }
                          });
                        }}
                      >
                        Save Prescription & Send Bill to Cashier
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              {/* Lab & Radiology Orders + Results */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Lab & Radiology Orders / Results</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Input
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    placeholder="Search lab or radiology tests..."
                  />
                  <div className="flex flex-wrap gap-2">
                    {filteredTests.map((t) => {
                      const active = selectedTestIds.includes(t.id);
                      return (
                        <Button
                          key={t.id}
                          type="button"
                          size="sm"
                          variant={active ? "default" : "outline"}
                          onClick={() =>
                            setSelectedTestIds((prev) =>
                              active ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                            )
                          }
                        >
                          {t.name} ({t.category}, {t.price_minor} AFN)
                        </Button>
                      );
                    })}
                  </div>

                  {selectedTestIds.length > 0 ? (
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        setMessage(null);
                        startTransition(async () => {
                          const res = await submitLabOrderAction({
                            visitId: selectedVisit.visitId,
                            patientId: selectedVisit.patientId,
                            testIds: selectedTestIds,
                          });
                          if (!res.ok) setMessage({ type: "err", text: res.error });
                          else {
                            setMessage({
                              type: "ok",
                              text: `Lab order created. Bill ${res.billNo} sent to cashier.`,
                            });
                              setSelectedTestIds([]);
                              openVisit(selectedVisit.visitId, true);
                          }
                        });
                      }}
                    >
                      Order Selected Tests ({selectedTestIds.length}) & Send Bill to Cashier
                    </Button>
                  ) : null}

                  {selectedVisit.labOrders.length > 0 ? (
                    <div className="space-y-2 border-t border-border pt-3">
                      <div className="text-xs font-semibold uppercase text-muted-foreground">
                        Ordered Tests & Results
                      </div>
                      {selectedVisit.labOrders.map((lo) => (
                        <div key={lo.id} className="rounded border border-border p-3 text-xs space-y-1">
                          <div className="flex justify-between font-medium">
                            <span>Order ({lo.status})</span>
                            <span className="flex gap-3">
                              <button
                                type="button"
                                className="text-primary hover:underline"
                                onClick={() =>
                                  window.open(`/app/print/test-request/${lo.id}`, "_blank")
                                }
                              >
                                Print Test Slip
                              </button>
                              <button
                                type="button"
                                className="text-primary hover:underline"
                                onClick={() => window.open(`/app/print/lab/${lo.id}`, "_blank")}
                              >
                                Print Report
                              </button>
                            </span>
                          </div>
                          {lo.items.map((item) => (
                            <div key={item.id} className="flex justify-between">
                              <span>
                                {item.test_name} ({item.category})
                              </span>
                              <span className="font-semibold">
                                {item.result
                                  ? `${item.result} ${item.unit}`
                                  : item.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
