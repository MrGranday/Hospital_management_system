"use server";

import { revalidatePath } from "next/cache";

import {
  admissionCreateSchema,
  admissionTransferSchema,
  bedCreateSchema,
  dischargeSchema,
  emergencyAdmitSchema,
  emergencyCreateSchema,
  emergencyDisposeSchema,
  inpatientVitalsSchema,
  medicationAdministerSchema,
  medicationScheduleSchema,
  nursingHandoverSchema,
  nursingTaskCompleteSchema,
  nursingTaskCreateSchema,
  wardCreateSchema,
} from "@/features/inpatient/schema";
import type {
  AdmissionSummary,
  BedSummary,
  EmergencySummary,
  InpatientSnapshot,
  InpatientSnapshotResult,
  InpatientVitalSummary,
  MedicationAdministrationSummary,
  NursingHandoverSummary,
  NursingTaskSummary,
  WardSummary,
} from "@/features/inpatient/snapshot-types";
import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to perform this action.";

async function getActor(permission: string) {
  try {
    const context = await requirePermission(permission);
    return context.hospitalId
      ? { userId: context.userId, hospitalId: context.hospitalId }
      : null;
  } catch {
    return null;
  }
}

function revalidateInpatient() {
  revalidatePath("/app/ipd");
  revalidatePath("/app/emergency");
  revalidatePath("/app/nursing");
}

export async function getInpatientSnapshotAction(): Promise<InpatientSnapshotResult> {
  const actor = await getActor("inpatient:admission:read");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };

  const supabase = await createSupabaseServerClient();
  const [wardsResult, bedsResult, admissionsResult, emergencyResult, tasksResult] =
    await Promise.all([
      supabase
        .from("wards")
        .select("id, name, ward_type, is_active")
        .eq("hospital_id", actor.hospitalId)
        .order("name"),
      supabase
        .from("beds")
        .select("id, ward_id, bed_number, status, daily_price_minor, currency")
        .eq("hospital_id", actor.hospitalId)
        .order("bed_number"),
      supabase
        .from("admissions")
        .select(
          "id, patient_id, bed_id, condition, diagnosis, expected_stay_days, admitted_at, notes, version",
        )
        .eq("hospital_id", actor.hospitalId)
        .eq("status", "admitted")
        .order("admitted_at", { ascending: false }),
      supabase
        .from("emergency_cases")
        .select(
          "id, patient_id, arrival_mode, chief_complaint, triage_level, status, temperature_c, heart_rate, respiratory_rate, blood_pressure_systolic, blood_pressure_diastolic, oxygen_saturation, arrived_at, notes, outcome_notes, version",
        )
        .eq("hospital_id", actor.hospitalId)
        .order("arrived_at", { ascending: false })
        .limit(100),
      supabase
        .from("nursing_tasks")
        .select(
          "id, admission_id, title, task_type, status, due_at, completed_at, notes, version",
        )
        .eq("hospital_id", actor.hospitalId)
        .order("status")
        .order("due_at")
        .limit(200),
    ]);

  if (
    wardsResult.error ||
    bedsResult.error ||
    admissionsResult.error ||
    emergencyResult.error ||
    tasksResult.error
  ) {
    return { ok: false, error: "Could not load inpatient data. Try again." };
  }

  const patientIds = Array.from(
    new Set([
      ...(admissionsResult.data ?? []).map((row) => row.patient_id),
      ...(emergencyResult.data ?? []).map((row) => row.patient_id),
    ]),
  );

  const patientsResult = patientIds.length
    ? await supabase
        .from("patients")
        .select("id, mrn, full_name")
        .eq("hospital_id", actor.hospitalId)
        .in("id", patientIds)
    : { data: [], error: null };

  if (patientsResult.error) {
    return { ok: false, error: "Could not load inpatient data. Try again." };
  }

  const admissionIds = (admissionsResult.data ?? []).map((row) => row.id);
  const [vitalsResult, medicationsResult, handoversResult] = await Promise.all([
    admissionIds.length
      ? supabase
          .from("vitals")
          .select(
            "id, admission_id, recorded_at, temperature_c, heart_rate, respiratory_rate, blood_pressure_systolic, blood_pressure_diastolic, oxygen_saturation, weight_kg, height_cm, notes",
          )
          .eq("hospital_id", actor.hospitalId)
          .in("admission_id", admissionIds)
          .order("recorded_at", { ascending: false })
          .limit(200)
      : { data: [], error: null },
    admissionIds.length
      ? supabase
          .from("nursing_medication_administrations")
          .select(
            "id, admission_id, medicine_name, dose, route, scheduled_at, status, administered_at, notes, version",
          )
          .eq("hospital_id", actor.hospitalId)
          .in("admission_id", admissionIds)
          .order("scheduled_at", { ascending: false })
          .limit(200)
      : { data: [], error: null },
    supabase
      .from("nursing_handovers")
      .select("id, shift, summary, pending_items, created_at")
      .eq("hospital_id", actor.hospitalId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (vitalsResult.error || medicationsResult.error || handoversResult.error) {
    return { ok: false, error: "Could not load inpatient data. Try again." };
  }

  const patients = new Map(
    (patientsResult.data ?? []).map((patient) => [
      patient.id,
      { name: patient.full_name, mrn: patient.mrn },
    ]),
  );
  const wards = new Map(
    (wardsResult.data ?? []).map((ward) => [ward.id, ward.name]),
  );
  const beds = new Map(
    (bedsResult.data ?? []).map((bed) => [
      bed.id,
      {
        bedNumber: bed.bed_number,
        wardId: bed.ward_id,
        wardName: wards.get(bed.ward_id) ?? "Unassigned",
      },
    ]),
  );

  const wardsOutput: WardSummary[] = (wardsResult.data ?? []).map((ward) => ({
    id: ward.id,
    name: ward.name,
    wardType: ward.ward_type,
    isActive: ward.is_active,
  }));

  const bedsOutput: BedSummary[] = (bedsResult.data ?? []).map((bed) => ({
    id: bed.id,
    wardId: bed.ward_id,
    wardName: wards.get(bed.ward_id) ?? "Unassigned",
    bedNumber: bed.bed_number,
    status: bed.status as BedSummary["status"],
    dailyPriceMinor: bed.daily_price_minor,
    currency: bed.currency,
  }));

  const admissionsOutput: AdmissionSummary[] = (admissionsResult.data ?? []).map((row) => {
    const patient = patients.get(row.patient_id);
    const bed = beds.get(row.bed_id);
    return {
      id: row.id,
      patientId: row.patient_id,
      patientName: patient?.name ?? "Unknown patient",
      mrn: patient?.mrn ?? "-",
      bedId: row.bed_id,
      bedNumber: bed?.bedNumber ?? "-",
      wardName: bed?.wardName ?? "Unassigned",
      condition: row.condition,
      diagnosis: row.diagnosis,
      expectedStayDays: row.expected_stay_days,
      admittedAt: row.admitted_at,
      notes: row.notes,
      version: row.version,
    };
  });

  const emergencyOutput: EmergencySummary[] = (emergencyResult.data ?? []).map((row) => {
    const patient = patients.get(row.patient_id);
    return {
      id: row.id,
      patientId: row.patient_id,
      patientName: patient?.name ?? "Unknown patient",
      mrn: patient?.mrn ?? "-",
      arrivalMode: row.arrival_mode,
      chiefComplaint: row.chief_complaint,
      triageLevel: row.triage_level,
      status: row.status as EmergencySummary["status"],
      temperatureC: row.temperature_c === null ? null : Number(row.temperature_c),
      heartRate: row.heart_rate,
      respiratoryRate: row.respiratory_rate,
      bloodPressureSystolic: row.blood_pressure_systolic,
      bloodPressureDiastolic: row.blood_pressure_diastolic,
      oxygenSaturation: row.oxygen_saturation,
      arrivedAt: row.arrived_at,
      notes: row.notes,
      outcomeNotes: row.outcome_notes,
      version: row.version,
    };
  });

  const admissions = new Map(
    admissionsOutput.map((admission) => [admission.id, admission]),
  );

  const tasksOutput: NursingTaskSummary[] = (tasksResult.data ?? []).map((row) => {
    const admission = admissions.get(row.admission_id);
    return {
      id: row.id,
      admissionId: row.admission_id,
      patientName: admission?.patientName ?? "Unknown patient",
      mrn: admission?.mrn ?? "-",
      bedNumber: admission?.bedNumber ?? "-",
      title: row.title,
      taskType: row.task_type,
      status: row.status as NursingTaskSummary["status"],
      dueAt: row.due_at,
      completedAt: row.completed_at,
      notes: row.notes,
      version: row.version,
    };
  });

  const vitalsOutput: InpatientVitalSummary[] = (vitalsResult.data ?? []).flatMap((row) => {
    if (!row.admission_id) return [];
    const admission = admissions.get(row.admission_id);
    return [
      {
        id: row.id,
        admissionId: row.admission_id,
        patientName: admission?.patientName ?? "Unknown patient",
        mrn: admission?.mrn ?? "-",
        bedNumber: admission?.bedNumber ?? "-",
        recordedAt: row.recorded_at,
        temperatureC: row.temperature_c === null ? null : Number(row.temperature_c),
        heartRate: row.heart_rate,
        respiratoryRate: row.respiratory_rate,
        bloodPressureSystolic: row.blood_pressure_systolic,
        bloodPressureDiastolic: row.blood_pressure_diastolic,
        oxygenSaturation: row.oxygen_saturation,
        weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
        heightCm: row.height_cm === null ? null : Number(row.height_cm),
        notes: row.notes,
      },
    ];
  });

  const medicationsOutput: MedicationAdministrationSummary[] = (medicationsResult.data ?? []).map(
    (row) => {
      const admission = admissions.get(row.admission_id);
      return {
        id: row.id,
        admissionId: row.admission_id,
        patientName: admission?.patientName ?? "Unknown patient",
        mrn: admission?.mrn ?? "-",
        bedNumber: admission?.bedNumber ?? "-",
        medicineName: row.medicine_name,
        dose: row.dose,
        route: row.route,
        scheduledAt: row.scheduled_at,
        status: row.status as MedicationAdministrationSummary["status"],
        administeredAt: row.administered_at,
        notes: row.notes,
        version: row.version,
      };
    },
  );

  const handoversOutput: NursingHandoverSummary[] = (handoversResult.data ?? []).map((row) => ({
    id: row.id,
    shift: row.shift,
    summary: row.summary,
    pendingItems: row.pending_items,
    createdAt: row.created_at,
  }));

  const snapshot: InpatientSnapshot = {
    wards: wardsOutput,
    beds: bedsOutput,
    admissions: admissionsOutput,
    emergency: emergencyOutput,
    tasks: tasksOutput,
    vitals: vitalsOutput,
    medications: medicationsOutput,
    handovers: handoversOutput,
    stats: {
      totalBeds: bedsOutput.length,
      availableBeds: bedsOutput.filter((bed) => bed.status === "available").length,
      occupiedBeds: bedsOutput.filter((bed) => bed.status === "occupied").length,
      activeAdmissions: admissionsOutput.length,
      emergencyActive: emergencyOutput.filter(
        (item) => item.status === "waiting" || item.status === "in_treatment",
      ).length,
      pendingTasks: tasksOutput.filter((task) => task.status === "pending").length,
    },
  };

  return { ok: true, snapshot };
}

export async function createWardAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:ward:manage");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = wardCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the ward details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("wards").insert({
    hospital_id: actor.hospitalId,
    name: parsed.data.name,
    ward_type: parsed.data.wardType,
  });
  if (error) return { ok: false, error: "Could not create the ward. Try again." };

  revalidateInpatient();
  return { ok: true };
}

export async function createBedAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:ward:manage");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = bedCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the bed details." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: ward } = await supabase
    .from("wards")
    .select("id")
    .eq("id", parsed.data.wardId)
    .eq("hospital_id", actor.hospitalId)
    .maybeSingle();
  if (!ward) return { ok: false, error: "Select a valid ward." };

  const { error } = await supabase.from("beds").insert({
    hospital_id: actor.hospitalId,
    ward_id: parsed.data.wardId,
    bed_number: parsed.data.bedNumber,
    daily_price_minor: parsed.data.dailyPriceMinor,
    currency: parsed.data.currency,
  });
  if (error) return { ok: false, error: "Could not create the bed. Try again." };

  revalidateInpatient();
  return { ok: true };
}

export async function admitPatientAction(
  input: unknown,
): Promise<{ ok: true; admissionId: string } | { ok: false; error: string }> {
  const actor = await getActor("inpatient:admission:create");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = admissionCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the admission details." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admit_patient", {
    p_patient_id: parsed.data.patientId,
    p_bed_id: parsed.data.bedId,
    p_diagnosis: parsed.data.diagnosis,
    p_condition: parsed.data.condition,
    p_expected_stay_days: parsed.data.expectedStayDays ?? undefined,
    p_notes: parsed.data.notes ?? undefined,
  });

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not admit the patient. Try again." };
  }

  revalidateInpatient();
  return { ok: true, admissionId: data };
}

export async function dischargePatientAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:discharge:create");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = dischargeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the discharge details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("discharge_admission", {
    p_admission_id: parsed.data.admissionId,
    p_outcome_notes: parsed.data.outcomeNotes ?? undefined,
    p_discharge_summary: parsed.data.dischargeSummary ?? undefined,
    p_discharge_type: parsed.data.dischargeType,
    p_override_reason: parsed.data.overrideReason ?? undefined,
  });
  if (error) return { ok: false, error: error.message };

  revalidateInpatient();
  return { ok: true };
}

export async function transferAdmissionAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:bed:assign");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = admissionTransferSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the transfer details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("transfer_admission", {
    p_admission_id: parsed.data.admissionId,
    p_to_bed_id: parsed.data.toBedId,
    p_reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: error.message };

  revalidateInpatient();
  return { ok: true };
}

export async function createEmergencyCaseAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:emergency:triage");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = emergencyCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the triage details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("emergency_cases").insert({
    hospital_id: actor.hospitalId,
    patient_id: parsed.data.patientId,
    provider_id: actor.userId,
    arrival_mode: parsed.data.arrivalMode,
    chief_complaint: parsed.data.chiefComplaint,
    triage_level: parsed.data.triageLevel,
    status: "waiting",
    temperature_c: parsed.data.temperatureC ?? null,
    heart_rate: parsed.data.heartRate ?? null,
    respiratory_rate: parsed.data.respiratoryRate ?? null,
    blood_pressure_systolic: parsed.data.bloodPressureSystolic ?? null,
    blood_pressure_diastolic: parsed.data.bloodPressureDiastolic ?? null,
    oxygen_saturation: parsed.data.oxygenSaturation ?? null,
    notes: parsed.data.notes ?? null,
  });
  if (error) return { ok: false, error: "Could not register the emergency case. Try again." };

  revalidateInpatient();
  return { ok: true };
}

export async function disposeEmergencyCaseAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:emergency:dispose");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = emergencyDisposeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the disposition details." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("emergency_cases")
    .update({
      status: parsed.data.status,
      outcome_notes: parsed.data.outcomeNotes,
      assessed_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.caseId)
    .eq("hospital_id", actor.hospitalId)
    .eq("version", parsed.data.version)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: "Could not update the emergency case. Try again." };
  if (!data) {
    return {
      ok: false,
      error: "This case was updated by someone else. Reload and try again.",
    };
  }

  revalidateInpatient();
  return { ok: true };
}

export async function admitEmergencyCaseAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:admission:create");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = emergencyAdmitSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the admission details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admit_emergency_case", {
    p_case_id: parsed.data.caseId,
    p_bed_id: parsed.data.bedId,
    p_diagnosis: parsed.data.diagnosis,
    p_condition: parsed.data.condition,
    p_expected_stay_days: parsed.data.expectedStayDays ?? undefined,
    p_notes: parsed.data.notes ?? undefined,
  });
  if (error) return { ok: false, error: error.message };

  revalidateInpatient();
  return { ok: true };
}

export async function recordInpatientVitalsAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:vitals:create");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = inpatientVitalsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the vital signs." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("record_inpatient_vitals", {
    p_admission_id: parsed.data.admissionId,
    p_temperature_c: parsed.data.temperatureC ?? undefined,
    p_heart_rate: parsed.data.heartRate ?? undefined,
    p_respiratory_rate: parsed.data.respiratoryRate ?? undefined,
    p_blood_pressure_systolic: parsed.data.bloodPressureSystolic ?? undefined,
    p_blood_pressure_diastolic: parsed.data.bloodPressureDiastolic ?? undefined,
    p_oxygen_saturation: parsed.data.oxygenSaturation ?? undefined,
    p_weight_kg: parsed.data.weightKg ?? undefined,
    p_height_cm: parsed.data.heightCm ?? undefined,
    p_notes: parsed.data.notes ?? undefined,
  });
  if (error) return { ok: false, error: error.message };

  revalidateInpatient();
  return { ok: true };
}

export async function scheduleMedicationAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:medication:administer");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = medicationScheduleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the medication details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("schedule_medication_administration", {
    p_admission_id: parsed.data.admissionId,
    p_medicine_name: parsed.data.medicineName,
    p_dose: parsed.data.dose,
    p_route: parsed.data.route,
    p_scheduled_at: parsed.data.scheduledAt,
    p_notes: parsed.data.notes ?? undefined,
  });
  if (error) return { ok: false, error: error.message };

  revalidateInpatient();
  return { ok: true };
}

export async function administerMedicationAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:medication:administer");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = medicationAdministerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the administration details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("administer_medication", {
    p_administration_id: parsed.data.administrationId,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes ?? undefined,
  });
  if (error) return { ok: false, error: error.message };

  revalidateInpatient();
  return { ok: true };
}

export async function createNursingHandoverAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:task:create");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = nursingHandoverSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the handover details." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_nursing_handover", {
    p_shift: parsed.data.shift,
    p_summary: parsed.data.summary,
    p_pending_items: parsed.data.pendingItems ?? undefined,
  });
  if (error) return { ok: false, error: error.message };

  revalidateInpatient();
  return { ok: true };
}

export async function createNursingTaskAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:task:create");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = nursingTaskCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the task details." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: admission } = await supabase
    .from("admissions")
    .select("id")
    .eq("id", parsed.data.admissionId)
    .eq("hospital_id", actor.hospitalId)
    .eq("status", "admitted")
    .maybeSingle();
  if (!admission) return { ok: false, error: "Select an active admission." };

  const { error } = await supabase.from("nursing_tasks").insert({
    hospital_id: actor.hospitalId,
    admission_id: parsed.data.admissionId,
    title: parsed.data.title,
    task_type: parsed.data.taskType,
    due_at: parsed.data.dueAt,
    notes: parsed.data.notes ?? null,
  });
  if (error) return { ok: false, error: "Could not create the nursing task. Try again." };

  revalidateInpatient();
  return { ok: true };
}

export async function completeNursingTaskAction(input: unknown): Promise<ActionResult> {
  const actor = await getActor("inpatient:task:complete");
  if (!actor) return { ok: false, error: NOT_AUTHORIZED };
  const parsed = nursingTaskCompleteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the task details." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("nursing_tasks")
    .update({
      status: "completed",
      completed_by: actor.userId,
      completed_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.taskId)
    .eq("hospital_id", actor.hospitalId)
    .eq("version", parsed.data.version)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: "Could not complete the task. Try again." };
  if (!data) {
    return {
      ok: false,
      error: "This task was updated by someone else. Reload and try again.",
    };
  }

  revalidateInpatient();
  return { ok: true };
}

