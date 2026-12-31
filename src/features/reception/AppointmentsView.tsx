"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import {
  cancelAppointmentAction,
  checkInAppointmentAction,
  createAppointmentAction,
  rescheduleAppointmentAction,
  searchPatientsAction,
} from "@/app/app/reception-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageToast } from "@/lib/notify";
import type {
  AppointmentRow,
  DepartmentDoctorOption,
  PatientRow,
} from "@/server/hospital/reception";

export function AppointmentsView({
  initialPatients,
  departments,
  initialAppointments,
  today,
}: {
  initialPatients: PatientRow[];
  departments: DepartmentDoctorOption[];
  initialAppointments: AppointmentRow[];
  today: string;
}) {
  const router = useRouter();
  const [optimisticAppointments, applyOptimisticStatus] = useOptimistic(
    initialAppointments,
    (list, update: { id: string; status: string }) =>
      list.map((item) => (item.id === update.id ? { ...item, status: update.status } : item)),
  );
  const [patients, setPatients] = useState<PatientRow[]>(initialPatients);
  const [selectedPatient, setSelectedPatient] = useState<PatientRow | null>(null);
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    departments[0]?.departmentId ?? "",
  );
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(
    departments[0]?.doctors[0]?.userId ?? "",
  );
  const [visitType, setVisitType] = useState<"opd" | "emergency">("opd");
  const [appointmentDate, setAppointmentDate] = useState<string>(today);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveDate, setMoveDate] = useState<string>(today);

  const activeDept = departments.find((d) => d.departmentId === selectedDeptId);
  const doctors = activeDept?.doctors ?? [];

  function handleSearchPatient(q: string) {
    startTransition(async () => {
      const rows = await searchPatientsAction(q);
      setPatients(rows);
    });
  }

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Reception</span>
            </div>
            <h1 className="hero-title">Appointments &amp; Queue</h1>
            <p className="hero-subtitle">Booking creates the visit, token, and fee bill automatically. Search before registering a patient.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline">
              Book Appointment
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

      <Card>
        <CardHeader>
          <CardTitle>Book Appointment</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>1. Select Patient *</Label>
            <Input
              placeholder="Search patient by name, phone, or ID..."
              onChange={(e) => handleSearchPatient(e.target.value)}
            />
            {selectedPatient ? (
              <div className="flex items-center justify-between rounded-md border border-primary bg-primary/5 p-2.5 text-sm">
                <span>
                  <strong>{selectedPatient.full_name}</strong> ({selectedPatient.mrn}) ·{" "}
                  {selectedPatient.phone || "No phone"}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedPatient(null)}
                >
                  Change
                </Button>
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1">
                {patients.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPatient(p)}
                    className="w-full text-left rounded-md border border-border p-2 text-sm hover:bg-muted"
                  >
                    <span className="font-medium">{p.full_name}</span>
                    {p.father_name ? ` (Father: ${p.father_name})` : ""} —{" "}
                    <span className="font-mono text-xs">{p.mrn}</span> · {p.age_years}y ·{" "}
                    {p.phone || "—"}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>2. Department *</Label>
            <div className="flex flex-wrap gap-2">
              {departments.map((d) => (
                <Button
                  key={d.departmentId}
                  type="button"
                  size="sm"
                  variant={selectedDeptId === d.departmentId ? "default" : "outline"}
                  onClick={() => {
                    setSelectedDeptId(d.departmentId);
                    setSelectedDoctorId(d.doctors[0]?.userId ?? "");
                  }}
                >
                  {d.departmentName}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>3. Doctor *</Label>
            <div className="flex flex-wrap gap-2">
              {doctors.length === 0 ? (
                <span className="text-sm text-muted-foreground">
                  No doctors assigned to this department.
                </span>
              ) : (
                doctors.map((doc) => (
                  <Button
                    key={doc.userId}
                    type="button"
                    size="sm"
                    variant={selectedDoctorId === doc.userId ? "default" : "outline"}
                    onClick={() => setSelectedDoctorId(doc.userId)}
                  >
                    {doc.fullName} ({doc.feeMinor} AFN)
                  </Button>
                ))
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Visit Type</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={visitType === "opd" ? "default" : "outline"}
                  onClick={() => setVisitType("opd")}
                >
                  OPD
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={visitType === "emergency" ? "default" : "outline"}
                  onClick={() => setVisitType("emergency")}
                >
                  Emergency
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="appt-date">Date</Label>
              <Input
                id="appt-date"
                type="date"
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
              />
            </div>
          </div>

          <Button
            type="button"
            disabled={pending || !selectedPatient || !selectedDeptId || !selectedDoctorId}
            onClick={() => {
              if (!selectedPatient) return;
              setMessage(null);
              startTransition(async () => {
                const fd = new FormData();
                fd.set("patientId", selectedPatient.id);
                fd.set("departmentId", selectedDeptId);
                fd.set("doctorId", selectedDoctorId);
                fd.set("visitType", visitType);
                fd.set("appointmentDate", appointmentDate);
                const res = await createAppointmentAction(fd);
                if (!res.ok) {
                  setMessage({ type: "err", text: res.error });
                } else {
                  setMessage({
                    type: "ok",
                    text: `Booked Token #${res.tokenNumber}. Fee bill ${res.billNo} sent to cashier.`,
                  });
                  setSelectedPatient(null);
                  router.refresh();
                }
              });
            }}
          >
            {pending ? "Booking..." : "Create Appointment & Fee Bill"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appointments ({optimisticAppointments.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {optimisticAppointments.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3 text-sm"
            >
              <div>
                <div className="font-semibold">
                  Token #{a.token_number} — {a.patient_name} ({a.patient_mrn})
                </div>
                <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5">
                  <span>
                    {a.appointment_date} · {a.doctor_name} ({a.department_name}) ·{" "}
                    {a.visit_type.toUpperCase()} · Bill {a.bill_no}
                  </span>
                  <StatusBadge status={a.bill_status} />
                  <StatusBadge status={a.status} />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => window.open(`/app/print/token/${a.id}`, "_blank")}
                >
                  Print Token
                </Button>

                {a.status === "scheduled" ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        setMessage(null);
                        const res = await checkInAppointmentAction(a.id);
                        if (!res.ok) setMessage({ type: "err", text: res.error });
                        else {
                          setMessage({ type: "ok", text: `Checked in token #${a.token_number}.` });
                          router.refresh();
                        }
                      })
                    }
                  >
                    Check In
                  </Button>
                ) : null}

                {movingId === a.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="date"
                      min={today}
                      value={moveDate}
                      onChange={(e) => setMoveDate(e.target.value)}
                      className="h-8 w-40"
                      aria-label={`New date for ${a.patient_name}`}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          setMessage(null);
                          const res = await rescheduleAppointmentAction(a.id, moveDate);
                          if (!res.ok) {
                            setMessage({ type: "err", text: res.error });
                          } else {
                            setMessage({
                              type: "ok",
                              text: `Moved ${a.patient_name} to ${res.appointmentDate}, token #${res.tokenNumber}.`,
                            });
                            setMovingId(null);
                            router.refresh();
                          }
                        })
                      }
                    >
                      Save Move
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => setMovingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : a.status === "scheduled" || a.status === "present" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      setMessage(null);
                      setMovingId(a.id);
                      setMoveDate(a.appointment_date >= today ? a.appointment_date : today);
                    }}
                  >
                    Move
                  </Button>
                ) : null}

                {a.status !== "cancelled" && a.status !== "completed" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={pending}
                    onClick={() => {
                      if (!window.confirm(`Cancel appointment for ${a.patient_name}?`)) return;
                      startTransition(async () => {
                        setMessage(null);
                        applyOptimisticStatus({ id: a.id, status: "cancelled" });
                        const res = await cancelAppointmentAction(
                          a.id,
                          "Cancelled at reception",
                        );
                        if (!res.ok) setMessage({ type: "err", text: res.error });
                        else {
                          setMessage({ type: "ok", text: `Cancelled token #${a.token_number}.` });
                          router.refresh();
                        }
                      });
                    }}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
