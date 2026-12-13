"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  User,
  Stethoscope,
  CircleDot,
  X,
  type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { Appointment } from "@/types/domain";
import { ColorAvatar, StatusPill } from "@/components/shared/ui-bits";
import { addDays, startOfWeek, toDateKey } from "@/lib/appointments/calendar";
import { useAppStore } from "@/store/app-store";
import {
  checkInAppointmentForUi,
  listAppointmentsForUi,
  listProvidersForUi,
  setAppointmentStatusForUi,
} from "@/features/appointments/ui-actions";

const STATUS_INFO: Record<Appointment["status"], { status: "success" | "warning" | "danger" | "info" | "neutral"; label: string }> = {
  scheduled: { status: "neutral", label: "Scheduled" },
  "checked-in": { status: "info", label: "Checked-in" },
  "in-progress": { status: "warning", label: "In Progress" },
  completed: { status: "success", label: "Completed" },
  cancelled: { status: "danger", label: "Cancelled" },
  "no-show": { status: "danger", label: "No-show" },
};

const TYPE_INFO: Record<Appointment["type"], { color: string; label: string }> = {
  new: { color: "bg-brand-500", label: "New" },
  "follow-up": { color: "bg-emerald-500", label: "Follow-up" },
  emergency: { color: "bg-rose-500", label: "Emergency" },
};

const HOURS = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"];

type Provider = { id: string; name: string; specialty: string; avatarColor: string };

export default function Appointments() {
  const { openModal, pushToast, appointmentsVersion, bumpAppointmentsVersion } = useAppStore();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [view, setView] = useState<"day" | "week">("day");
  const [realAppointments, setRealAppointments] = useState<Appointment[] | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [statusAction, setStatusAction] = useState<{ status: "cancelled" | "no-show"; reason: string } | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([listAppointmentsForUi(), listProvidersForUi()])
      .then(([appointmentsResult, providersResult]) => {
        if (!active) return;
        if (appointmentsResult.ok) {
          setRealAppointments(appointmentsResult.appointments);
        } else {
          pushToast({
            title: "Could not load appointments",
            description: appointmentsResult.error,
            variant: "danger",
          });
        }
        if (providersResult.ok) {
          setProviders(providersResult.providers);
        }
      })
      .catch(() => {
        if (active) {
          pushToast({
            title: "Could not load appointments",
            description: "Check your connection and try again.",
            variant: "danger",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [pushToast, appointmentsVersion]);

  const allAppointments = useMemo(() => realAppointments ?? [], [realAppointments]);

  const selectedDateKey = toDateKey(selectedDate);

  const dayAppointments = useMemo(
    () =>
      allAppointments
        .filter((a) => a.date === selectedDateKey)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [allAppointments, selectedDateKey],
  );

  const weekDays = useMemo(() => {
    const start = startOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, index) => addDays(start, index));
  }, [selectedDate]);

  const weekAppointments = useMemo(() => {
    const keys = new Set(weekDays.map(toDateKey));
    return allAppointments
      .filter((a) => keys.has(a.date))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [allAppointments, weekDays]);

  const visibleAppointments = view === "day" ? dayAppointments : weekAppointments;

  const shiftDate = (delta: number) => {
    setSelectedDate(addDays(selectedDate, view === "week" ? delta * 7 : delta));
  };

  const openAppointment = (appointment: Appointment) => {
    setStatusAction(null);
    setActionError("");
    setSelectedAppointment(appointment);
  };

  const checkIn = async () => {
    if (!selectedAppointment) return;
    setActionPending(true);
    setActionError("");
    const result = await checkInAppointmentForUi(selectedAppointment.id);
    setActionPending(false);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    pushToast({ title: "Patient checked in", description: "Visit added to the OPD queue.", variant: "success" });
    bumpAppointmentsVersion();
    setSelectedAppointment(null);
  };

  const updateStatus = async () => {
    if (!selectedAppointment || !statusAction) return;
    if (!statusAction.reason.trim()) {
      setActionError("Enter a reason for cancelling or marking no-show.");
      return;
    }
    setActionPending(true);
    setActionError("");
    const result = await setAppointmentStatusForUi({
      appointmentId: selectedAppointment.id,
      status: statusAction.status,
      reason: statusAction.reason,
    });
    setActionPending(false);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    pushToast({
      title: statusAction.status === "cancelled" ? "Appointment cancelled" : "Marked no-show",
      description: selectedAppointment.patientName,
      variant: "success",
    });
    bumpAppointmentsVersion();
    setStatusAction(null);
    setSelectedAppointment(null);
  };

  useEffect(() => {
    if (!selectedAppointment) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedAppointment(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedAppointment]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-medium text-brand-600 uppercase tracking-wider">Appointment Scheduling</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Calendar</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage patient appointments across all departments</p>
        </div>
        <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" onClick={() => openModal("newAppointment")}>
          <Plus className="h-4 w-4 mr-1.5" />
          New Appointment
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Calendar grid */}
        <Card className="lg:col-span-3 border-border/60 shadow-soft rounded-xl">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" className="h-8 w-8 p-0" onClick={() => shiftDate(-1)} aria-label={view === "week" ? "Previous week" : "Previous day"}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 className="font-semibold">
                {view === "day"
                  ? selectedDate.toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })
                  : `${weekDays[0]?.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })} - ${weekDays[6]?.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}`}
              </h2>
              <Button variant="outline" size="sm" className="h-8 w-8 p-0" onClick={() => shiftDate(1)} aria-label={view === "week" ? "Next week" : "Next day"}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-lg">
              <button
                onClick={() => setView("day")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                  view === "day" ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Day
              </button>
              <button
                onClick={() => setView("week")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                  view === "week" ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Week
              </button>
            </div>
          </div>

          {realAppointments === null ? (
            <div className="p-4">
              <ModuleSkeleton kind="appointments" contentOnly />
            </div>
          ) : null}

          {realAppointments !== null && view === "day" && (
            <div className="grid grid-cols-[60px_1fr]">
            {/* Hours column */}
            <div className="border-r border-border">
              {HOURS.map((h) => (
                <div key={h} className="h-20 px-2 py-1 text-[10px] font-medium text-muted-foreground border-b border-border/50 text-right tabular-nums">
                  {h}
                </div>
              ))}
            </div>

            {/* Schedule column */}
            <div className="relative">
              {HOURS.map((h, hourIdx) => (
                <div key={h} className="h-20 border-b border-border/50 relative">
                  {dayAppointments
                    .filter((a) => {
                      const aptHour = parseInt(a.time.split(":")[0]!);
                      return aptHour === parseInt(h);
                    })
                    .map((apt, i) => {
                      const typeInfo = TYPE_INFO[apt.type];
                      const statusInfo = STATUS_INFO[apt.status];
                      const minutes = parseInt(apt.time.split(":")[1]!);
                      const topOffset = (minutes / 60) * 80; // 80px per hour
                      const height = (apt.duration / 60) * 80;
                      return (
                        <motion.button
                          key={apt.id}
                          type="button"
                          initial={{ opacity: 0, scale: 0.97 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.3, delay: hourIdx * 0.05 + i * 0.03 }}
                          className="group absolute left-2 right-2 rounded-lg border-l-4 bg-card border-border shadow-soft hover:z-30 hover:shadow-premium transition-all cursor-pointer text-left"
                          style={{
                            top: topOffset,
                            height: Math.max(60, height - 4),
                            borderLeftColor: typeInfo.color,
                          }}
                          onClick={() => openAppointment(apt)}
                          aria-label={`Open appointment for ${apt.patientName} at ${apt.time}`}
                        >
                          <div className="p-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground truncate">{apt.patientName}</p>
                                <p className="text-xs text-muted-foreground truncate">{apt.reason}</p>
                              </div>
                              <StatusPill status={statusInfo.status}>{statusInfo.label}</StatusPill>
                            </div>
                            <div className="flex items-center gap-2 mt-1.5 text-[11px] text-muted-foreground">
                              <span className="flex items-center gap-0.5">
                                <Clock className="h-3 w-3" />
                                {apt.time}
                              </span>
                              <span className="flex items-center gap-0.5">
                                <Stethoscope className="h-3 w-3" />
                                {apt.doctorName.split(" ").slice(-1)[0]}
                              </span>
                            </div>
                          </div>
                          <div className="pointer-events-none absolute left-0 right-0 top-full z-40 mt-1 hidden rounded-lg border border-border bg-card p-3 text-xs shadow-premium group-hover:block">
                            <p className="flex items-center gap-1.5 font-medium text-foreground">
                              <Stethoscope className="h-3.5 w-3.5 text-brand-600" />
                              {apt.doctorName}
                            </p>
                            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                              <Clock className="h-3.5 w-3.5" />
                              {apt.time} Â· {apt.duration} min Â· {TYPE_INFO[apt.type].label}
                            </p>
                            <p className="mt-1.5 text-muted-foreground">
                              Next: {appointmentNextStep(apt)}
                            </p>
                          </div>
                        </motion.button>
                      );
                    })}
                </div>
              ))}
            </div>
            </div>
          )}

          {realAppointments !== null && view === "week" && (
            <div className="overflow-x-auto">
              <div className="grid min-w-[840px] grid-cols-7 gap-px bg-border">
                {weekDays.map((day) => {
                  const key = toDateKey(day);
                  const items = weekAppointments.filter((appointment) => appointment.date === key);
                  const isSelected = key === selectedDateKey;

                  return (
                    <div key={key} className="bg-card">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(day);
                          setView("day");
                        }}
                        className={`flex w-full items-center justify-between px-2 py-2 text-left transition-colors hover:bg-accent/40 ${
                          isSelected ? "bg-brand-50/70" : ""
                        }`}
                        aria-label={`Open ${day.toLocaleDateString("en-US", {
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                        })}`}
                      >
                        <span>
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {day.toLocaleDateString("en-US", { weekday: "short" })}
                          </span>
                          <span className={`text-sm font-semibold ${isSelected ? "text-brand-700" : ""}`}>
                            {day.getDate()}
                          </span>
                        </span>
                        {items.length > 0 && (
                          <span className="rounded-full bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                            {items.length}
                          </span>
                        )}
                      </button>
                      <div className="min-h-[280px] space-y-1.5 border-t border-border/50 p-1.5">
                        {items.length === 0 ? (
                          <p className="px-1.5 py-2 text-[11px] text-muted-foreground">No appointments</p>
                        ) : (
                          items.map((apt) => {
                            const typeInfo = TYPE_INFO[apt.type];
                            return (
                              <button
                                key={apt.id}
                                type="button"
                                onClick={() => openAppointment(apt)}
                                className="w-full rounded-md border border-border border-l-4 bg-card p-1.5 text-left shadow-soft transition-all hover:shadow-premium"
                                style={{ borderLeftColor: typeInfo.color }}
                                aria-label={`Open appointment for ${apt.patientName} at ${apt.time}`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                                  <span className="font-medium tabular-nums text-foreground">{apt.time}</span>
                                  <span>{apt.duration}m</span>
                                </div>
                                <p className="mt-0.5 truncate text-xs font-semibold text-foreground">{apt.patientName}</p>
                                <p className="truncate text-[10px] text-muted-foreground">{apt.reason}</p>
                                <p className="mt-0.5 flex items-center gap-0.5 truncate text-[10px] text-muted-foreground">
                                  <Stethoscope className="h-2.5 w-2.5 shrink-0" />
                                  {apt.doctorName}
                                </p>
                                <p className="mt-0.5 truncate text-[10px] text-brand-700">Next: {appointmentNextStep(apt)}</p>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        {/* Side panel - doctors */}
        <div className="space-y-4">
          <Card className="border-border/60 shadow-soft rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">Doctors on Schedule</h3>
            <div className="space-y-2">
              {providers.length === 0 ? (
                <p className="text-xs text-muted-foreground">No providers available.</p>
              ) : (
                providers.map((provider) => {
                  const assigned = visibleAppointments.filter((a) => a.doctorId === provider.id);
                  const busy = assigned.some((a) => a.status === "in-progress");
                  return (
                    <div key={provider.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-accent/30 transition-colors">
                      <ColorAvatar name={provider.name} color={provider.avatarColor} size="sm" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{provider.name}</p>
                        <p className="text-[10px] text-muted-foreground">{provider.specialty}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <CircleDot className={`h-3 w-3 ${busy ? "text-amber-500" : "text-emerald-500"}`} />
                        <span className="text-[10px] text-muted-foreground">{assigned.length}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          <Card className="border-border/60 shadow-soft rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">
              {view === "day" ? "Day Summary" : "Week Summary"}
            </h3>
            <div className="space-y-3">
              <SummaryRow label="Total" value={visibleAppointments.length} color="bg-brand-500" />
              <SummaryRow label="Completed" value={visibleAppointments.filter((a) => a.status === "completed").length} color="bg-emerald-500" />
              <SummaryRow label="In Progress" value={visibleAppointments.filter((a) => a.status === "in-progress").length} color="bg-amber-500" />
              <SummaryRow label="Scheduled" value={visibleAppointments.filter((a) => a.status === "scheduled" || a.status === "checked-in").length} color="bg-blue-500" />
            </div>
          </Card>

          <Card className="border-border/60 shadow-soft rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">Appointment Types</h3>
            <div className="space-y-2">
              {(Object.keys(TYPE_INFO) as Appointment["type"][]).map((type) => {
                const count = visibleAppointments.filter((a) => a.type === type).length;
                return (
                  <div key={type} className="flex items-center gap-2 text-xs">
                    <span className={`w-2.5 h-2.5 rounded-full ${TYPE_INFO[type].color}`} />
                    <span className="flex-1 text-muted-foreground">{TYPE_INFO[type].label}</span>
                    <span className="font-semibold tabular-nums">{count}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      <AnimatePresence>
        {selectedAppointment && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setSelectedAppointment(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Appointment for ${selectedAppointment.patientName}`}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-card shadow-premium"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-border p-5">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Appointment</p>
                  <h2 className="mt-1 truncate text-lg font-semibold">{selectedAppointment.patientName}</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">{selectedAppointment.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"
                  aria-label="Close appointment details"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <DetailItem icon={User} label="Patient" value={selectedAppointment.patientName} />
                  <DetailItem icon={Stethoscope} label="Doctor" value={selectedAppointment.doctorName} />
                  <DetailItem
                    icon={CalendarDays}
                    label="Date"
                    value={new Date(`${selectedAppointment.date}T00:00:00`).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  />
                  <DetailItem
                    icon={Clock}
                    label="Time"
                    value={`${selectedAppointment.time} Â· ${selectedAppointment.duration} min`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={STATUS_INFO[selectedAppointment.status].status}>
                    {STATUS_INFO[selectedAppointment.status].label}
                  </StatusPill>
                  <Badge variant="outline">{TYPE_INFO[selectedAppointment.type].label} patient</Badge>
                </div>

                <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-700">
                    <ArrowRight className="h-3.5 w-3.5" />
                    Next step
                  </p>
                  <p className="mt-1 text-sm text-foreground">{appointmentNextStep(selectedAppointment)}</p>
                </div>
              </div>

              <div className="space-y-3 border-t border-border bg-accent/20 p-4">
                {statusAction && (
                  <div className="space-y-2">
                    <Input
                      value={statusAction.reason}
                      onChange={(event) =>
                        setStatusAction((current) =>
                          current ? { ...current, reason: event.target.value } : current,
                        )
                      }
                      placeholder={
                        statusAction.status === "cancelled"
                          ? "Reason for cancellation"
                          : "Reason for no-show"
                      }
                      aria-label="Status change reason"
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setStatusAction(null)}>
                        Back
                      </Button>
                      <Button size="sm" onClick={() => void updateStatus()} disabled={actionPending}>
                        {actionPending ? "Saving..." : "Confirm"}
                      </Button>
                    </div>
                  </div>
                )}
                {actionError && <p className="text-sm text-destructive">{actionError}</p>}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button variant="outline" onClick={() => setSelectedAppointment(null)}>
                    Close
                  </Button>
                  {selectedAppointment.status === "scheduled" && (
                    <Button onClick={() => void checkIn()} disabled={actionPending}>
                      Check in
                    </Button>
                  )}
                  {selectedAppointment.status !== "completed" &&
                    selectedAppointment.status !== "cancelled" &&
                    selectedAppointment.status !== "no-show" && (
                      <>
                        <Button
                          variant="outline"
                          onClick={() => setStatusAction({ status: "no-show", reason: "" })}
                          disabled={actionPending}
                        >
                          No-show
                        </Button>
                        <Button
                          variant="outline"
                          className="text-destructive"
                          onClick={() => setStatusAction({ status: "cancelled", reason: "" })}
                          disabled={actionPending}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  <Button
                    className="bg-brand-600 hover:bg-brand-700"
                    onClick={() => {
                      setSelectedAppointment(null);
                      openModal("newAppointment");
                    }}
                  >
                    <Plus className="h-4 w-4 mr-1.5" />
                    New Appointment
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DetailItem({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-accent/20 p-3">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </p>
      <p className="mt-1 truncate text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function appointmentNextStep(appointment: Appointment): string {
  switch (appointment.status) {
    case "scheduled":
      return "Check in at reception, then record vitals before the consultation.";
    case "checked-in":
      return "Record vitals and send the patient to the doctor.";
    case "in-progress":
      return "Finish the consultation, then issue prescriptions and billing.";
    case "completed":
      return "Visit complete. Send to billing or pharmacy if anything was ordered.";
    case "cancelled":
      return "No next step. Reschedule if the patient still needs care.";
    case "no-show":
      return "Contact the patient to reschedule the appointment.";
  }
  return "No next step.";
}

function SummaryRow({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full ${color}`} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
    </div>
  );
}
