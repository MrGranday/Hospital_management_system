"use server";

import { z } from "zod";

import type { PatientChart, PatientChartResult } from "@/features/emr/chart-types";
import {
  hasPermission,
  requirePermission,
} from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

const patientIdSchema = z.string().uuid("Select a valid patient.");

function ageFromDate(value: string | null) {
  if (!value) return 0;
  const birth = new Date(value);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return Math.max(0, age);
}

export async function getPatientChartAction(patientId: unknown): Promise<PatientChartResult> {
  const parsedId = patientIdSchema.safeParse(patientId);
  if (!parsedId.success) return { ok: false, error: "Select a valid patient." };

  try {
    const context = await requirePermission("opd:visit:read");
    if (!context.hospitalId) return { ok: false, error: "You do not have access to this chart." };

    const supabase = await createSupabaseServerClient();
    const canReadLabResults = hasPermission(context, "lab:order:read");
    const { data: patient, error: patientError } = await supabase
      .from("patients")
      .select(
        "id, mrn, full_name, sex, date_of_birth, phone, blood_group, created_at",
      )
      .eq("hospital_id", context.hospitalId)
      .eq("id", parsedId.data)
      .is("deleted_at", null)
      .maybeSingle();

    if (patientError || !patient) return { ok: false, error: "Patient not found." };

    const [
      allergiesResult,
      problemsResult,
      diagnosesResult,
      prescriptionsResult,
      visitsResult,
      labOrdersResult,
    ] = await Promise.all([
        supabase
          .from("allergies")
          .select("id, allergen, reaction, severity, is_active")
          .eq("hospital_id", context.hospitalId)
          .eq("patient_id", parsedId.data)
          .is("deleted_at", null)
          .order("recorded_at", { ascending: false }),
        supabase
          .from("problems")
          .select("id, condition, icd_code, is_active, onset_date")
          .eq("hospital_id", context.hospitalId)
          .eq("patient_id", parsedId.data)
          .is("deleted_at", null)
          .order("created_at", { ascending: false }),
        supabase
          .from("diagnoses")
          .select("id, icd_code, description, is_primary, is_chronic, diagnosed_at, visit_id")
          .eq("hospital_id", context.hospitalId)
          .eq("patient_id", parsedId.data)
          .is("deleted_at", null)
          .order("diagnosed_at", { ascending: false })
          .limit(50),
        supabase
          .from("prescriptions")
          .select(
            "id, status, prescribed_at, valid_until, notes, prescription_items (id, medication_name, dosage, frequency, duration, quantity, instructions)",
          )
          .eq("hospital_id", context.hospitalId)
          .eq("patient_id", parsedId.data)
          .is("deleted_at", null)
          .order("prescribed_at", { ascending: false })
          .limit(30),
        supabase
          .from("visits")
          .select("id, status, created_at, started_at, completed_at, chief_complaint, notes")
          .eq("hospital_id", context.hospitalId)
          .eq("patient_id", parsedId.data)
          .order("created_at", { ascending: false })
          .limit(50),
        canReadLabResults
          ? supabase
              .from("lab_orders")
              .select("id, order_no, priority")
              .eq("hospital_id", context.hospitalId)
              .eq("patient_id", parsedId.data)
              .is("deleted_at", null)
              .order("ordered_at", { ascending: false })
              .limit(50)
          : Promise.resolve({ data: [], error: null }),
      ]);

    if (
      allergiesResult.error ||
      problemsResult.error ||
      diagnosesResult.error ||
      prescriptionsResult.error ||
      visitsResult.error ||
      labOrdersResult.error
    ) {
      return { ok: false, error: "Could not load the patient chart. Try again." };
    }

    const visits = visitsResult.data ?? [];
    const visitIds = visits.map((visit) => visit.id);
    const labOrderIds = (labOrdersResult.data ?? []).map((order) => order.id);

    const [notesResult, vitalsResult, labItemsResult] = await Promise.all([
      visitIds.length
        ? supabase
            .from("clinical_notes")
            .select("id, visit_id, note_type, title, content, is_confidential, created_at")
            .eq("hospital_id", context.hospitalId)
            .in("visit_id", visitIds)
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      visitIds.length
        ? supabase
            .from("vitals")
            .select(
              "id, recorded_at, temperature_c, heart_rate, respiratory_rate, blood_pressure_systolic, blood_pressure_diastolic, oxygen_saturation, pain_score, weight_kg, height_cm, bmi, notes",
            )
            .eq("hospital_id", context.hospitalId)
            .in("visit_id", visitIds)
            .order("recorded_at", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      labOrderIds.length
        ? supabase
            .from("lab_order_items")
            .select(
              "id, lab_order_id, test_name, result_value, result_unit, reference_range, flag, verified_at",
            )
            .eq("hospital_id", context.hospitalId)
            .in("lab_order_id", labOrderIds)
            .eq("verified", true)
            .is("acknowledged_at", null)
            .is("deleted_at", null)
            .order("verified_at", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (notesResult.error || vitalsResult.error || labItemsResult.error) {
      return { ok: false, error: "Could not load the patient chart. Try again." };
    }

    const labOrdersById = new Map(
      (labOrdersResult.data ?? []).map((order) => [order.id, order]),
    );
    const pendingLabResults: PatientChart["pendingLabResults"] = (
      labItemsResult.data ?? []
    ).flatMap((row) => {
      const order = labOrdersById.get(row.lab_order_id);
      if (!order || !row.result_value) return [];
      return [
        {
          id: row.id,
          orderId: order.id,
          orderNumber: order.order_no,
          testName: row.test_name,
          resultValue: row.result_value,
          resultUnit: row.result_unit,
          referenceRange: row.reference_range,
          flag: row.flag as PatientChart["pendingLabResults"][number]["flag"],
          verifiedAt: row.verified_at,
          priority: order.priority as PatientChart["pendingLabResults"][number]["priority"],
        },
      ];
    });

    const chart: PatientChart = {
      patient: {
        id: patient.id,
        mrn: patient.mrn,
        name: patient.full_name,
        sex: patient.sex as PatientChart["patient"]["sex"],
        dateOfBirth: patient.date_of_birth,
        age: ageFromDate(patient.date_of_birth),
        phone: patient.phone,
        bloodGroup: patient.blood_group,
        registeredOn: patient.created_at,
      },
      allergies: (allergiesResult.data ?? []).map((row) => ({
        id: row.id,
        allergen: row.allergen,
        reaction: row.reaction,
        severity: row.severity as PatientChart["allergies"][number]["severity"],
        isActive: row.is_active,
      })),
      problems: (problemsResult.data ?? []).map((row) => ({
        id: row.id,
        condition: row.condition,
        icdCode: row.icd_code,
        isActive: row.is_active,
        onsetDate: row.onset_date,
      })),
      diagnoses: (diagnosesResult.data ?? []).map((row) => ({
        id: row.id,
        icdCode: row.icd_code,
        description: row.description,
        isPrimary: row.is_primary,
        isChronic: row.is_chronic,
        diagnosedAt: row.diagnosed_at,
        visitId: row.visit_id,
      })),
      prescriptions: (prescriptionsResult.data ?? []).map((row) => ({
        id: row.id,
        status: row.status as PatientChart["prescriptions"][number]["status"],
        prescribedAt: row.prescribed_at,
        validUntil: row.valid_until,
        notes: row.notes,
        items: (row.prescription_items ?? []).map((item) => ({
          id: item.id,
          medicationName: item.medication_name,
          dosage: item.dosage,
          frequency: item.frequency,
          duration: item.duration,
          quantity: item.quantity,
          instructions: item.instructions,
        })),
      })),
      visits: visits.map((row) => ({
        id: row.id,
        status: row.status as PatientChart["visits"][number]["status"],
        createdAt: row.created_at,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        chiefComplaint: row.chief_complaint,
        notes: row.notes,
      })),
      notes: (notesResult.data ?? []).map((row) => ({
        id: row.id,
        visitId: row.visit_id,
        noteType: row.note_type as PatientChart["notes"][number]["noteType"],
        title: row.title,
        content: row.content,
        isConfidential: row.is_confidential,
        createdAt: row.created_at,
      })),
      pendingLabResults,
      vitals: (vitalsResult.data ?? []).map((row) => ({
        id: row.id,
        recordedAt: row.recorded_at,
        temperatureC: row.temperature_c === null ? null : Number(row.temperature_c),
        heartRate: row.heart_rate,
        respiratoryRate: row.respiratory_rate,
        bloodPressureSystolic: row.blood_pressure_systolic,
        bloodPressureDiastolic: row.blood_pressure_diastolic,
        oxygenSaturation: row.oxygen_saturation,
        painScore: row.pain_score,
        weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
        heightCm: row.height_cm === null ? null : Number(row.height_cm),
        bmi: row.bmi === null ? null : Number(row.bmi),
        notes: row.notes,
      })),
    };

    return { ok: true, chart };
  } catch {
    return { ok: false, error: "You do not have permission to read this chart." };
  }
}
