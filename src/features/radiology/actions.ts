"use server";

import { revalidatePath } from "next/cache";

import {
  imagingExamSchema,
  radiologyCatalogOrderCreateSchema,
  radiologyOrderUpdateSchema,
  radiologyReportSchema,
  radiologyStartSchema,
} from "@/features/radiology/schema";
import type {
  ImagingExamUi,
  RadiologyAttachmentUi,
  RadiologyOrder,
  RadiologyPatient,
  RadiologyPriority,
  RadiologySnapshotResult,
  RadiologyStatus,
} from "@/features/radiology/radiology-types";
import {
  radiologyAttachmentInfo,
  safeRadiologyFileName,
} from "@/lib/radiology/attachments";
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
    const context = await requirePermission("radiology:order:read");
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
      examId: row.exam_id,
      examName: row.exam_name ?? row.clinical_note ?? "Imaging study",
      modality: row.modality ?? "Other",
      bodyPart: row.body_part ?? "",
      prepInstructions: row.prep_instructions,
      clinicalNote: row.clinical_note ?? "",
      report: row.report,
      reportFindings: row.report_findings,
      reportImpression: row.report_impression,
      reportVersion: row.report_version,
      reportFinalizedAt: row.report_finalized_at,
      scheduledAt: row.scheduled_at,
      patientPrepared: row.patient_prepared,
      performedBy: row.performed_by,
      performedByName: row.performed_by_name,
      performedAt: row.performed_at,
      attachmentCount: row.attachment_count,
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
      canCreate: hasPermission(context, "radiology:order:create"),
      canUpdate: hasPermission(context, "radiology:report:create"),
      canVerify: hasPermission(context, "radiology:report:sign"),
      canPrint: hasPermission(context, "radiology:report:print"),
      canUpload: hasPermission(context, "radiology:attachment:upload"),
      canManageCatalog: hasPermission(context, "radiology:catalog:manage"),
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function listRadiologyPatientsAction(): Promise<
  { ok: true; patients: RadiologyPatient[] } | { ok: false; error: string }
> {
  try {
    const context = await requirePermission("radiology:order:read");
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

export async function listImagingExamsAction(input?: {
  query?: string;
  includeInactive?: boolean;
}): Promise<
  { ok: true; exams: ImagingExamUi[]; canManage: boolean } | { ok: false; error: string }
> {
  try {
    const context = await requirePermission("radiology:order:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_imaging_exams", {
      p_query: input?.query?.trim() || undefined,
      p_include_inactive: input?.includeInactive ?? false,
    });

    if (error) return { ok: false, error: "Could not load the exam catalog. Try again." };

    return {
      ok: true,
      exams: (data ?? []).map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        modality: row.modality,
        bodyPart: row.body_part,
        prepInstructions: row.prep_instructions,
        priceMinor: row.price_minor,
        currency: row.currency,
        isActive: row.is_active,
      })),
      canManage: hasPermission(context, "radiology:catalog:manage"),
    };
  } catch {
    return { ok: false, error: "You do not have permission to view the exam catalog." };
  }
}

export async function createImagingExamAction(input: unknown): Promise<
  { ok: true; examId: string } | { ok: false; error: string }
> {
  const parsed = imagingExamSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the exam details." };
  }

  try {
    await requirePermission("radiology:catalog:manage");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_imaging_exam", {
      p_code: parsed.data.code,
      p_name: parsed.data.name,
      p_modality: parsed.data.modality,
      p_body_part: parsed.data.bodyPart ?? undefined,
      p_prep_instructions: parsed.data.prepInstructions ?? undefined,
      p_price_minor: parsed.data.priceMinor,
    });

    if (error || !data) {
      return {
        ok: false,
        error:
          error?.message === "exam_code_exists"
            ? "An exam with this code already exists."
            : "Could not add the exam. Try again.",
      };
    }

    revalidateRadiology();
    return { ok: true, examId: data };
  } catch {
    return { ok: false, error: "You do not have permission to manage the exam catalog." };
  }
}

export async function updateImagingExamAction(input: {
  examId: string;
  name: string;
  modality: string;
  bodyPart?: string | null;
  prepInstructions?: string | null;
  priceMinor: number;
  isActive: boolean;
}): Promise<ActionResult> {
  try {
    await requirePermission("radiology:catalog:manage");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("update_imaging_exam", {
      p_exam_id: input.examId,
      p_name: input.name,
      p_modality: input.modality,
      p_body_part: input.bodyPart ?? "",
      p_prep_instructions: input.prepInstructions ?? "",
      p_price_minor: input.priceMinor,
      p_is_active: input.isActive,
    });

    if (error || data !== true) {
      return { ok: false, error: "Could not update the exam. Try again." };
    }

    revalidateRadiology();
    return { ok: true };
  } catch {
    return { ok: false, error: "You do not have permission to manage the exam catalog." };
  }
}

export async function createRadiologyOrderAction(input: unknown): Promise<
  { ok: true; orderId: string } | { ok: false; error: string }
> {
  try {
    const context = await requirePermission("radiology:order:create");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const parsed = radiologyCatalogOrderCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the order details." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_radiology_order_catalog", {
      p_patient_id: parsed.data.patientId,
      p_provider_id: context.userId,
      p_priority: parsed.data.priority,
      p_clinical_note: parsed.data.clinicalNote ?? "",
      p_exam_id: parsed.data.examId,
      p_visit_id: parsed.data.visitId ?? undefined,
      p_scheduled_at: parsed.data.scheduledAt ?? undefined,
    });

    if (error || !data) return { ok: false, error: "Could not create the imaging order. Try again." };

    revalidateRadiology();
    return { ok: true, orderId: data };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function startRadiologyStudyAction(
  input: unknown,
): Promise<{ ok: true } | { ok: false; error: string; code?: "payment_required" }> {
  const parsed = radiologyStartSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the study details." };
  }

  try {
    await requirePermission("radiology:exam:perform");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("start_radiology_study", {
      p_order_id: parsed.data.orderId,
      p_override_reason: parsed.data.overrideReason ?? undefined,
    });

    if (error || data !== true) {
      if (error?.message === "payment_required") {
        return {
          ok: false,
          error: "The study is unpaid. Collect payment first or record an override reason.",
          code: "payment_required",
        };
      }
      if (error?.message === "not_authorized") {
        return { ok: false, error: "You do not have permission to release unpaid studies." };
      }
      return { ok: false, error: "Could not start the study. Try again." };
    }

    revalidateRadiology();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function saveRadiologyReportAction(input: unknown): Promise<
  { ok: true; version: number } | { ok: false; error: string }
> {
  const parsed = radiologyReportSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the report." };
  }

  try {
    await requirePermission(
      parsed.data.finalize ? "radiology:report:sign" : "radiology:report:create",
    );
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("save_radiology_report", {
      p_order_id: parsed.data.orderId,
      p_findings: parsed.data.findings,
      p_impression: parsed.data.impression ?? undefined,
      p_finalize: parsed.data.finalize,
      p_amend_reason: parsed.data.amendReason ?? undefined,
    });

    if (error || data === null) {
      const message =
        error?.message === "amend_reason_required"
          ? "Enter a reason for amending the finalized report."
          : error?.message === "report_already_finalized"
            ? "This report is finalized. Use amend with a reason."
            : "Could not save the report. Try again.";
      return { ok: false, error: message };
    }

    revalidateRadiology();
    return { ok: true, version: data };
  } catch {
    return { ok: false, error: "You do not have permission to save imaging reports." };
  }
}

export async function updateRadiologyOrderAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("radiology:exam:perform");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const parsed = radiologyOrderUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the update." };
    }

    if (!parsed.data.status) {
      return { ok: false, error: "Choose a status." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("orders")
      .update({ status: parsed.data.status })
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

export async function uploadRadiologyAttachmentAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context = await requirePermission("radiology:attachment:upload");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const orderId = String(formData.get("orderId") ?? "");
    const file = formData.get("file");
    if (!orderId) return { ok: false, error: "Unknown imaging order." };
    if (!(file instanceof File)) return { ok: false, error: "Choose a file to upload." };
    const attachmentInfo = radiologyAttachmentInfo(file.type);
    if (!attachmentInfo) {
      return { ok: false, error: "Use a PDF, JPG, PNG or WebP file." };
    }
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      return { ok: false, error: "Use a file smaller than 10 MB." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: order } = await supabase
      .from("orders")
      .select("id")
      .eq("id", orderId)
      .eq("hospital_id", context.hospitalId)
      .eq("kind", "radiology")
      .is("deleted_at", null)
      .maybeSingle();

    if (!order) return { ok: false, error: "Unknown imaging order." };

    const storagePath = `${context.hospitalId}/radiology/${orderId}/${crypto.randomUUID()}.${attachmentInfo.extension}`;
    const { error: uploadError } = await supabase.storage
      .from("radiology-attachments")
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (uploadError) return { ok: false, error: "Could not upload the attachment. Try again." };

    const { error: insertError } = await supabase.from("radiology_attachments").insert({
      hospital_id: context.hospitalId,
      order_id: orderId,
      file_name: safeRadiologyFileName(file.name),
      file_path: storagePath,
      file_size: file.size,
      mime_type: file.type,
      attachment_type: attachmentInfo.kind,
      uploaded_by: context.userId,
    });

    if (insertError) {
      await supabase.storage.from("radiology-attachments").remove([storagePath]);
      return { ok: false, error: "Could not save the attachment. Try again." };
    }

    revalidateRadiology();
    return { ok: true };
  } catch {
    return { ok: false, error: "You do not have permission to upload attachments." };
  }
}

export async function listRadiologyAttachmentsAction(
  orderId: string,
): Promise<{ ok: true; attachments: RadiologyAttachmentUi[] } | { ok: false; error: string }> {
  try {
    const context = await requirePermission("radiology:order:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("radiology_attachments")
      .select("id, file_name, mime_type, file_size, created_at")
      .eq("order_id", orderId)
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });

    if (error) return { ok: false, error: "Could not load attachments. Try again." };

    return {
      ok: true,
      attachments: (data ?? []).map((row) => ({
        id: row.id,
        fileName: row.file_name,
        mimeType: row.mime_type ?? "application/octet-stream",
        sizeBytes: row.file_size ?? 0,
        createdAt: row.created_at,
      })),
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function getRadiologyAttachmentUrlAction(
  attachmentId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    const context = await requirePermission("radiology:order:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: attachment } = await supabase
      .from("radiology_attachments")
      .select("file_path")
      .eq("id", attachmentId)
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null)
      .maybeSingle();

    if (!attachment) return { ok: false, error: "Unknown attachment." };

    const { data, error } = await supabase.storage
      .from("radiology-attachments")
      .createSignedUrl(attachment.file_path, 120);

    if (error || !data?.signedUrl) {
      return { ok: false, error: "Could not open the attachment. Try again." };
    }

    return { ok: true, url: data.signedUrl };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function deleteRadiologyAttachmentAction(attachmentId: string): Promise<ActionResult> {
  try {
    const context = await requirePermission("radiology:attachment:upload");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: attachment } = await supabase
      .from("radiology_attachments")
      .select("id, file_path")
      .eq("id", attachmentId)
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null)
      .maybeSingle();

    if (!attachment) return { ok: false, error: "Unknown attachment." };

    const { data, error } = await supabase.rpc("delete_radiology_attachment", {
      p_attachment_id: attachmentId,
    });

    if (error || data !== true) {
      return { ok: false, error: "Could not delete the attachment. Try again." };
    }

    await supabase.storage.from("radiology-attachments").remove([attachment.file_path]);
    revalidateRadiology();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}
