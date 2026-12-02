"use server";

import { revalidatePath } from "next/cache";

import {
  radiologyOrderCreateSchema,
  radiologyOrderUpdateSchema,
} from "@/features/radiology/schema";
import type {
  RadiologyOrder,
  RadiologyPatient,
  RadiologyPriority,
  RadiologySnapshotResult,
  RadiologyStatus,
} from "@/features/radiology/radiology-types";
import { hasPermission, requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to perform this action.";

function asStatus(value: string): RadiologyStatus {
  if (value === "in_progress" || value === "completed" || value === "cancelled") {
    return value;
  }
  return "ordered";
}

function asPriority(value: string): RadiologyPriority {
  if (value === "urgent" || value === "stat") return value;
  return "routine";
}

function revalidateRadiology() {
  revalidatePath("/app/radiology");
}

export async function getRadiologySnapshotAction(): Promise<RadiologySnapshotResult> {
  try {
    const context = await requirePermission("imaging:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_radiology_orders", { p_limit: 200 });

    if (error) return { ok: false, error: "Could not load imaging orders. Try again." };

    const orders: RadiologyOrder[] = (data ?? []).map((row) => ({
      id: row.id,
      patientId: row.patient_id,
      patientName: row.patient_name,
      patientMrn: row.patient_mrn,
      orderedBy: row.ordered_by,
      providerName: row.provider_name,
      status: asStatus(row.status),
      priority: asPriority(row.priority),
      examName: row.exam_name ?? row.clinical_note ?? "Imaging study",
      modality: row.modality ?? "Other",
      bodyPart: row.body_part ?? "",
      clinicalNote: row.clinical_note ?? "",
      report: row.report,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      version: row.version,
    }));

    return {
      ok: true,
      orders,
      stats: {
        total: orders.length,
        ordered: orders.filter((order) => order.status === "ordered").length,
        inProgress: orders.filter((order) => order.status === "in_progress").length,
        completed: orders.filter((order) => order.status === "completed").length,
      },
      canCreate: hasPermission(context, "imaging:create"),
      canUpdate: hasPermission(context, "imaging:update"),
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function listRadiologyPatientsAction(): Promise<
  { ok: true; patients: RadiologyPatient[] } | { ok: false; error: string }
> {
  try {
    const context = await requirePermission("imaging:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("patients")
      .select("id, full_name, mrn")
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null)
      .order("full_name")
      .limit(300);

    if (error) return { ok: false, error: "Could not load patients. Try again." };

    return {
      ok: true,
      patients: (data ?? []).map((row) => ({
        id: row.id,
        name: row.full_name,
        mrn: row.mrn,
      })),
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createRadiologyOrderAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("imaging:create");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const parsed = radiologyOrderCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the order details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("orders").insert({
      hospital_id: context.hospitalId,
      patient_id: parsed.data.patientId,
      kind: "radiology",
      source: "walk_in",
      ordered_by: context.userId,
      status: "ordered",
      priority: parsed.data.priority,
      exam_name: parsed.data.examName,
      modality: parsed.data.modality,
      body_part: parsed.data.bodyPart,
      clinical_note: parsed.data.clinicalNote,
    });

    if (error) return { ok: false, error: "Could not create the imaging order. Try again." };

    revalidateRadiology();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function updateRadiologyOrderAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("imaging:update");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const parsed = radiologyOrderUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the update." };
    }

    const updates: {
      status?: string;
      report?: string | null;
      reported_by?: string;
      reported_at?: string;
    } = {};

    if (parsed.data.status) updates.status = parsed.data.status;
    if (parsed.data.report !== undefined) {
      updates.report = parsed.data.report;
      updates.reported_by = context.userId;
      updates.reported_at = new Date().toISOString();
      if (!parsed.data.status) updates.status = "completed";
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("orders")
      .update(updates)
      .eq("id", parsed.data.orderId)
      .eq("hospital_id", context.hospitalId)
      .eq("kind", "radiology")
      .eq("version", parsed.data.version)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    if (error) return { ok: false, error: "Could not update the imaging order. Try again." };
    if (!data) {
      return { ok: false, error: "This order was changed by someone else. Reload and try again." };
    }

    revalidateRadiology();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}
