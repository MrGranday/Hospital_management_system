"use server";

import { z } from "zod";

import type { Appointment } from "@/types/domain";
import { appointmentCreateSchema } from "@/lib/appointments/schema";
import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

const AVATAR_COLORS = [
  "#2563eb",
  "#0891b2",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#16a34a",
  "#ca8a04",
  "#dc2626",
];

function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const color = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  return color ?? AVATAR_COLORS[0] ?? "#2563eb";
}

function hospitalTimeParts(iso: string, timeZone: string): { date: string; time: string } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${hour}:${get("minute")}`,
  };
}

function durationMinutes(startsAt: string, endsAt: string): number {
  const diff = new Date(endsAt).getTime() - new Date(startsAt).getTime();
  return Math.max(5, Math.round(diff / 60_000));
}

export async function listAppointmentsForUi() {
  try {
    const context = await requirePermission("reception:appointment:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: settings } = await supabase
      .from("hospital_settings")
      .select("timezone")
      .eq("hospital_id", context.hospitalId)
      .maybeSingle();
    const timeZone = settings?.timezone ?? "UTC";

    const { data, error } = await supabase.rpc("list_appointments", {
      p_limit: 500,
      p_offset: 0,
    });

    if (error) {
      return { ok: false as const, error: "Could not load appointments. Try again." };
    }

    const appointments: Appointment[] = (data ?? []).map((row) => {
      const start = hospitalTimeParts(row.starts_at, timeZone);
      return {
        id: row.id,
        patientId: row.patient_id,
        patientName: row.patient_name,
        doctorId: row.provider_id,
        doctorName: row.provider_name,
        department: "Care provider",
        time: start.time,
        date: start.date,
        duration: durationMinutes(row.starts_at, row.ends_at),
        status: row.status as Appointment["status"],
        reason: row.reason,
        type: row.type as Appointment["type"],
      };
    });

    return { ok: true as const, appointments };
  } catch {
    return { ok: false as const, error: "You do not have permission to view appointments." };
  }
}

export async function listProvidersForUi() {
  try {
    const context = await requirePermission("reception:appointment:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_providers");

    if (error) {
      return { ok: false as const, error: "Could not load providers. Try again." };
    }

    const providers = (data ?? []).map((row) => ({
      id: row.user_id,
      name: row.full_name,
      specialty: "Care provider",
      avatarColor: avatarColor(row.user_id),
    }));

    return { ok: true as const, providers };
  } catch {
    return { ok: false as const, error: "You do not have permission to view providers." };
  }
}

export async function createAppointmentForUi(input: {
  patientId: string;
  providerId: string;
  startsAt: string;
  endsAt: string;
  type: string;
  reason: string;
  notes: string;
}) {
  try {
    const context = await requirePermission("reception:appointment:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const parsed = appointmentCreateSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false as const,
        error: parsed.error.issues[0]?.message ?? "Check the appointment details.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_appointment", {
      p_patient_id: parsed.data.patientId,
      p_provider_id: parsed.data.providerId,
      p_starts_at: parsed.data.startsAt,
      p_ends_at: parsed.data.endsAt,
      p_type: parsed.data.type,
      p_reason: parsed.data.reason,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error || !data) {
      return { ok: false as const, error: "Could not create the appointment. Try again." };
    }

    return { ok: true as const, appointmentId: data.id };
  } catch {
    return { ok: false as const, error: "You do not have permission to create appointments." };
  }
}

const appointmentIdSchema = z.string().uuid("Unknown appointment.");

const appointmentStatusSchema = z.object({
  appointmentId: z.string().uuid("Unknown appointment."),
  status: z.enum(["scheduled", "checked-in", "in-progress", "completed", "cancelled", "no-show"]),
  reason: z.string().trim().max(500, "Use 500 characters or fewer.").optional().default(""),
});

function appointmentRpcError(message: string): string {
  if (message.includes("not_authorized")) return "You do not have permission to change appointments.";
  if (message.includes("invalid_appointment")) return "Select a valid appointment.";
  if (message.includes("invalid_status")) return "Select a valid appointment status.";
  if (message.includes("reason_required")) return "Enter a reason for cancelling or marking no-show.";
  if (message.includes("appointment_closed")) return "This appointment is already closed.";
  if (message.includes("appointment_patient_mismatch")) return "The appointment belongs to another patient.";
  return "Could not update the appointment. Try again.";
}

export async function checkInAppointmentForUi(appointmentId: string) {
  const parsed = appointmentIdSchema.safeParse(appointmentId);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Unknown appointment." };
  }

  try {
    await requirePermission("reception:visit:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("check_in_appointment", {
      p_appointment_id: parsed.data,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? appointmentRpcError(error.message) : "Could not check in the appointment." };
    }

    return { ok: true as const, visitId: data.id };
  } catch {
    return { ok: false as const, error: "You do not have permission to check in appointments." };
  }
}

export async function setAppointmentStatusForUi(input: {
  appointmentId: string;
  status: "scheduled" | "checked-in" | "in-progress" | "completed" | "cancelled" | "no-show";
  reason?: string;
}) {
  const parsed = appointmentStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the appointment details." };
  }
  if ((parsed.data.status === "cancelled" || parsed.data.status === "no-show") && !parsed.data.reason) {
    return { ok: false as const, error: "Enter a reason for cancelling or marking no-show." };
  }

  try {
    await requirePermission("reception:appointment:update");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("set_appointment_status", {
      p_appointment_id: parsed.data.appointmentId,
      p_status: parsed.data.status,
      p_reason: parsed.data.reason || undefined,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? appointmentRpcError(error.message) : "Could not update the appointment." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to update appointments." };
  }
}
