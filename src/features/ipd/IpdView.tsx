"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useAutoRefresh } from "@/lib/hooks/use-auto-refresh";
import {
  addWardNoteAction,
  admitPatientAction,
  dischargeBedAction,
  transferBedAction,
} from "@/app/app/ipd-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useMessageToast } from "@/lib/notify";
import type { IpdPageData } from "@/server/hospital/ipd";

export function IpdView({ initial }: { initial: IpdPageData }) {
  const router = useRouter();
  useAutoRefresh();
  const [selectedVisitId, setSelectedVisitId] = useState(
    initial.openVisitsForAdmission[0]?.visitId ?? "",
  );
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [transferAdmissionId, setTransferAdmissionId] = useState<string | null>(null);
  const effectiveVisitId = initial.openVisitsForAdmission.some(
    (v) => v.visitId === selectedVisitId,
  )
    ? selectedVisitId
    : (initial.openVisitsForAdmission[0]?.visitId ?? "");
  const transferAdmission = initial.wards
    .flatMap((w) => w.beds)
    .find((b) => b.admission?.id === transferAdmissionId)?.admission;

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Wards &amp; Beds</span>
            </div>
            <h1 className="hero-title">IPD Bed Board</h1>
            <p className="hero-subtitle">Admit patients to free beds, record daily ward notes, and release beds on discharge. Discharge requires cashier clearance.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => {}}>
              Admit Patient
            </Button>
          </div>
        </div>
      </section>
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

      {initial.openVisitsForAdmission.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Admission Requests & Open Visits</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {initial.openVisitsForAdmission.map((v) => (
              <Button
                key={v.visitId}
                type="button"
                size="sm"
                variant={effectiveVisitId === v.visitId ? "default" : "outline"}
                onClick={() => setSelectedVisitId(v.visitId)}
              >
                {v.patientName} ({v.patientMrn}) ·{" "}
                {v.visitType === "ipd" ? "ADMISSION REQUESTED" : v.visitType.toUpperCase()}
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {initial.wards.map((ward) => (
        <Card key={ward.id}>
          <CardHeader>
            <CardTitle>{ward.name}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ward.beds.map((bed) => (
              <div
                key={bed.id}
                className={`rounded-lg border p-4 space-y-3 ${
                  bed.status === "occupied"
                    ? "border-amber-300 bg-amber-50/50"
                    : "border-emerald-300 bg-emerald-50/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">{bed.bed_number}</span>
                  <StatusBadge status={bed.status} />
                </div>
                <div className="text-xs text-muted-foreground">
                  {bed.daily_price_minor} AFN / day
                </div>

                {bed.status === "free" ? (
                  <div className="space-y-2">
                    {transferAdmissionId && transferAdmission ? (
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        disabled={pending}
                        onClick={() => {
                          setMessage(null);
                          startTransition(async () => {
                            const res = await transferBedAction(transferAdmissionId, bed.id);
                            if (!res.ok) {
                              setMessage({ type: "err", text: res.error });
                            } else {
                              setMessage({
                                type: "ok",
                                text: `${transferAdmission.patientName} transferred to ${bed.bed_number}.`,
                              });
                              setTransferAdmissionId(null);
                              router.refresh();
                            }
                          });
                        }}
                      >
                        Transfer {transferAdmission.patientName} Here
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant={transferAdmissionId ? "outline" : "default"}
                      className="w-full"
                      disabled={pending || !effectiveVisitId}
                      onClick={() => {
                        setMessage(null);
                        startTransition(async () => {
                          const res = await admitPatientAction(effectiveVisitId, bed.id);
                          if (!res.ok) setMessage({ type: "err", text: res.error });
                          else {
                            setMessage({ type: "ok", text: `Admitted to ${bed.bed_number}.` });
                            router.refresh();
                          }
                        });
                      }}
                    >
                      Admit Selected Patient
                    </Button>
                  </div>
                ) : bed.admission ? (
                  <div className="space-y-2 border-t border-border pt-2 text-xs">
                    <div className="font-semibold">
                      {bed.admission.patientName} ({bed.admission.patientMrn})
                    </div>
                    <div className="text-muted-foreground">
                      Admitted: {new Date(bed.admission.admittedAt).toLocaleDateString()}
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant={transferAdmissionId === bed.admission.id ? "secondary" : "outline"}
                      className="w-full"
                      disabled={pending}
                      onClick={() => {
                        setMessage(null);
                        setTransferAdmissionId((current) =>
                          current === bed.admission!.id ? null : bed.admission!.id,
                        );
                      }}
                    >
                      {transferAdmissionId === bed.admission.id
                        ? "Cancel Transfer"
                        : "Transfer Bed"}
                    </Button>

                    {bed.admission.notes.slice(0, 3).map((n) => (
                      <div key={n.id} className="rounded bg-white/80 p-1.5 border border-border">
                        {n.note}
                      </div>
                    ))}

                    <div className="flex gap-1">
                      <Input
                        value={noteInputs[bed.admission.id] ?? ""}
                        onChange={(e) =>
                          setNoteInputs((prev) => ({
                            ...prev,
                            [bed.admission!.id]: e.target.value,
                          }))
                        }
                        placeholder="Daily ward note..."
                        className="h-8 text-xs bg-white"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                          const text = noteInputs[bed.admission!.id] ?? "";
                          if (!text.trim()) return;
                          startTransition(async () => {
                            setMessage(null);
                            const res = await addWardNoteAction(bed.admission!.id, text);
                            if (res.ok) {
                              setNoteInputs((prev) => ({ ...prev, [bed.admission!.id]: "" }));
                              router.refresh();
                            } else {
                              setMessage({ type: "err", text: res.error });
                            }
                          });
                        }}
                      >
                        Add
                      </Button>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="w-full"
                      disabled={pending}
                      onClick={() => {
                        const note = window.prompt(
                          `Discharge note for ${bed.admission!.patientName}:`,
                          bed.admission!.dischargeNote || "Discharged in stable condition",
                        );
                        if (note === null) return;
                        startTransition(async () => {
                          setMessage(null);
                          const res = await dischargeBedAction(bed.admission!.id, note);
                          router.refresh();
                          if (!res.ok) setMessage({ type: "err", text: res.error });
                          else {
                            setMessage({
                              type: "ok",
                              text: res.billNo
                                ? `Bed ${bed.bed_number} released. Stay bill ${res.billNo} sent to cashier.`
                                : `Bed ${bed.bed_number} released.`,
                            });
                          }
                        });
                      }}
                    >
                      Discharge & Release Bed
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
