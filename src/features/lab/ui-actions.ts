"use server";

import { z } from "zod";

import type {
  LabFlag,
  LabInboxItemUi,
  LabOrderStatus,
  LabOrderTestUi,
  LabOrderUi,
  LabPriority,
  LabSpecimenUi,
  LabTestUi,
} from "@/features/lab/lab-types";
import {
  hasPermission,
  requirePermission,
} from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { labOrderCancelSchema, labOrderStartSchema } from "@/lib/lab/schema";
import {
  validateWalkInOrderInput,
  walkInSearchSchema,
} from "@/lib/lab/walk-in-order";

function uiStatus(dbStatus: string, tests: LabOrderTestUi[]): LabOrderStatus {
  if (dbStatus === "cancelled") return "cancelled";

  const active = tests.filter((test) => test.status !== "cancelled");
  if (active.length > 0 && active.every((test) => test.verified)) {
    return "verified";
  }

  if (dbStatus === "completed") return "completed";
  if (dbStatus === "in_progress") return "in-progress";
  if (dbStatus === "sample_collected") return "sample-collected";
  return "pending";
}

function orderType(tests: LabOrderTestUi[]): "pathology" | "radiology" {
  return "pathology";
}

function priority(value: string): LabPriority {
  if (value === "urgent" || value === "stat") return value;
  return "routine";
}

function asFlag(value: string | null): LabFlag | null {
  if (
    value === "normal" ||
    value === "high" ||
    value === "low" ||
    value === "critical" ||
    value === "abnormal" ||
    value === "unknown"
  ) {
    return value;
  }
  return null;
}

export async function listLabOrdersForUi() {
  try {
    const context = await requirePermission("lab:order:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: orderRows, error: ordersError } = await supabase.rpc("list_lab_orders", {
      p_limit: 200,
    });

    if (ordersError) {
      return { ok: false as const, error: "Could not load lab orders. Try again." };
    }

    const orderIds = (orderRows ?? []).map((row) => row.id);
    const itemsByOrder = new Map<string, LabOrderTestUi[]>();
    const specimensByOrder = new Map<string, LabSpecimenUi[]>();

    if (orderIds.length > 0) {
      const { data: itemRows, error: itemsError } = await supabase
        .from("lab_order_items")
        .select(
          "id, lab_order_id, lab_test_id, test_name, test_code, status, result_value, result_unit, reference_range, is_abnormal, flag, flag_override_reason, verified, verified_at, entered_at, acknowledged_at",
        )
        .in("lab_order_id", orderIds)
        .eq("hospital_id", context.hospitalId)
        .is("deleted_at", null)
        .order("created_at", { ascending: true });

      if (itemsError) {
        return { ok: false as const, error: "Could not load lab tests. Try again." };
      }

      for (const item of itemRows ?? []) {
        const list = itemsByOrder.get(item.lab_order_id) ?? [];
        list.push({
          id: item.id,
          labTestId: item.lab_test_id,
          name: item.test_name,
          code: item.test_code,
          status: item.status,
          resultValue: item.result_value,
          resultUnit: item.result_unit,
          referenceRange: item.reference_range,
          isAbnormal: item.is_abnormal ?? false,
          flag: asFlag(item.flag),
          flagOverrideReason: item.flag_override_reason,
          verified: item.verified === true,
          verifiedAt: item.verified_at,
          enteredAt: item.entered_at,
          acknowledgedAt: item.acknowledged_at,
        });
        itemsByOrder.set(item.lab_order_id, list);
      }

      const { data: specimenRows, error: specimenError } = await supabase
        .from("specimens")
        .select(
          "id, lab_order_id, specimen_no, sample_type, status, collected_at, received_at, rejection_reason, recollection_requested",
        )
        .in("lab_order_id", orderIds)
        .eq("hospital_id", context.hospitalId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (specimenError) {
        return { ok: false as const, error: "Could not load specimens. Try again." };
      }

      for (const specimen of specimenRows ?? []) {
        const list = specimensByOrder.get(specimen.lab_order_id) ?? [];
        list.push({
          id: specimen.id,
          number: specimen.specimen_no,
          sampleType: specimen.sample_type,
          status: specimen.status as LabSpecimenUi["status"],
          collectedAt: specimen.collected_at,
          receivedAt: specimen.received_at,
          rejectionReason: specimen.rejection_reason,
          recollectionRequested: specimen.recollection_requested,
        });
        specimensByOrder.set(specimen.lab_order_id, list);
      }
    }

    const orders: LabOrderUi[] = (orderRows ?? []).map((row) => {
      const tests = itemsByOrder.get(row.id) ?? [];
      return {
        id: row.id,
        number: row.order_no,
        patientId: row.patient_id,
        patientName: row.patient_name,
        mrn: row.patient_mrn || row.customer_phone || "Walk-in",
        isWalkIn: row.is_walk_in === true,
        customerPhone: row.customer_phone,
        orderedBy: row.provider_name,
        orderedAt: row.ordered_at,
        collectedAt: row.collected_at,
        completedAt: row.completed_at,
        type: orderType(tests),
        tests,
        specimens: specimensByOrder.get(row.id) ?? [],
        status: uiStatus(row.status, tests),
        priority: priority(row.priority),
        resultReady: tests.some(
          (test) => test.resultValue !== null && test.resultValue.trim() !== "",
        ),
        version: row.version,
      };
    });

    return {
      ok: true as const,
      orders,
      canCreate: hasPermission(context, "lab:order:create"),
      canUpdate: hasPermission(context, "lab:result:create"),
      canStart: hasPermission(context, "lab:sample:collect"),
      canCancel: hasPermission(context, "lab:order:cancel"),
      canVerify: hasPermission(context, "lab:result:verify"),
    };
  } catch {
    return { ok: false as const, error: "You do not have permission to view lab orders." };
  }
}

export async function listLabProvidersForUi() {
  try {
    const context = await requirePermission("lab:order:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_lab_providers");

    if (error) {
      return { ok: false as const, error: "Could not load providers. Try again." };
    }

    return {
      ok: true as const,
      providers: (data ?? []).map((row) => ({ id: row.user_id, name: row.full_name })),
    };
  } catch {
    return { ok: false as const, error: "You do not have permission to view providers." };
  }
}

export async function listLabTestsForUi(input?: { query?: string; includeInactive?: boolean }) {
  try {
    const context = await requirePermission("lab:catalog:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_lab_tests", {
      p_query: input?.query?.trim() || undefined,
      p_include_inactive: input?.includeInactive ?? false,
    });

    if (error) {
      return { ok: false as const, error: "Could not load the test catalog. Try again." };
    }

    const tests: LabTestUi[] = (data ?? []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      category: row.category,
      sampleType: row.sample_type,
      unit: row.unit,
      priceMinor: row.price_minor,
      currency: row.currency,
      referenceLow: row.reference_low === null ? null : Number(row.reference_low),
      referenceHigh: row.reference_high === null ? null : Number(row.reference_high),
      referenceText: row.reference_text,
      criticalLow: row.critical_low === null ? null : Number(row.critical_low),
      criticalHigh: row.critical_high === null ? null : Number(row.critical_high),
      isActive: row.is_active,
    }));

    return { ok: true as const, tests, canManage: hasPermission(context, "lab:catalog:manage") };
  } catch {
    return { ok: false as const, error: "You do not have permission to view the test catalog." };
  }
}

const createTestSchema = z.object({
  code: z.string().trim().min(1, "Enter a test code.").max(40, "Use 40 characters or fewer."),
  name: z.string().trim().min(1, "Enter a test name.").max(200, "Use 200 characters or fewer."),
  category: z.enum([
    "hematology",
    "chemistry",
    "microbiology",
    "serology",
    "urinalysis",
    "pathology",
    "other",
  ]),
  sampleType: z.string().trim().min(1, "Enter a sample type.").max(40, "Use 40 characters or fewer."),
  unit: z.string().trim().max(40, "Use 40 characters or fewer.").optional().default(""),
  priceMinor: z.coerce.number().int().min(0, "Price cannot be negative.").default(0),
  referenceLow: z.union([z.coerce.number(), z.literal("")]).optional(),
  referenceHigh: z.union([z.coerce.number(), z.literal("")]).optional(),
  referenceText: z.string().trim().max(120, "Use 120 characters or fewer.").optional().default(""),
  criticalLow: z.union([z.coerce.number(), z.literal("")]).optional(),
  criticalHigh: z.union([z.coerce.number(), z.literal("")]).optional(),
});

function numberOrNull(value: number | "" | undefined): number | null {
  if (value === "" || value === undefined) return null;
  return Number.isFinite(value) ? value : null;
}

export async function createLabTestForUi(input: {
  code: string;
  name: string;
  category: string;
  sampleType: string;
  unit?: string;
  priceMinor?: number;
  referenceLow?: number | "";
  referenceHigh?: number | "";
  referenceText?: string;
  criticalLow?: number | "";
  criticalHigh?: number | "";
}) {
  const parsed = createTestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the test details.",
    };
  }

  try {
    await requirePermission("lab:catalog:manage");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_lab_test", {
      p_code: parsed.data.code,
      p_name: parsed.data.name,
      p_category: parsed.data.category,
      p_sample_type: parsed.data.sampleType,
      p_unit: parsed.data.unit || undefined,
      p_price_minor: parsed.data.priceMinor,
      p_reference_low: numberOrNull(parsed.data.referenceLow) ?? undefined,
      p_reference_high: numberOrNull(parsed.data.referenceHigh) ?? undefined,
      p_reference_text: parsed.data.referenceText || undefined,
      p_critical_low: numberOrNull(parsed.data.criticalLow) ?? undefined,
      p_critical_high: numberOrNull(parsed.data.criticalHigh) ?? undefined,
    });

    if (error || !data) {
      return {
        ok: false as const,
        error:
          error?.message === "test_code_exists"
            ? "A test with this code already exists."
            : "Could not add the test. Try again.",
      };
    }

    return { ok: true as const, testId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to manage the test catalog." };
  }
}

const createInputSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  providerId: z.string().uuid("Select a valid provider."),
  priority: z.enum(["routine", "urgent", "stat"]),
  notes: z.string().trim().max(1000, "Use 1000 characters or fewer.").optional().default(""),
  testIds: z
    .array(z.string().uuid("Select a valid test."))
    .min(1, "Add at least one test.")
    .max(50, "Add 50 tests or fewer."),
  visitId: z.string().uuid().optional(),
});

export async function createLabOrderForUi(input: {
  patientId: string;
  providerId: string;
  priority: LabPriority;
  notes?: string;
  testIds: string[];
  visitId?: string;
}) {
  const parsed = createInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the lab order details.",
    };
  }

  try {
    const context = await requirePermission("lab:order:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_lab_order_catalog", {
      p_patient_id: parsed.data.patientId,
      p_provider_id: parsed.data.providerId,
      p_priority: parsed.data.priority,
      p_notes: parsed.data.notes || undefined,
      p_test_ids: parsed.data.testIds,
      p_visit_id: parsed.data.visitId,
    });

    if (error || !data) {
      return { ok: false as const, error: "Could not create the lab order. Try again." };
    }

    return { ok: true as const, orderId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create lab orders." };
  }
}

export async function searchWalkInCustomersForUi(input?: { query?: string }) {
  const parsed = walkInSearchSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the search text.",
    };
  }

  try {
    await requirePermission("lab:order:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("search_walk_in_customers", {
      p_query: parsed.data.query || undefined,
    });

    if (error) {
      return { ok: false as const, error: "Could not search walk-in customers. Try again." };
    }

    return {
      ok: true as const,
      customers: (data ?? []).map((row) => ({
        id: row.id,
        name: row.full_name,
        phone: row.phone,
      })),
    };
  } catch {
    return { ok: false as const, error: "You do not have permission to search walk-in customers." };
  }
}

export async function createWalkInLabOrderForUi(input: {
  customerId?: string;
  fullName?: string;
  phone?: string;
  customerNotes?: string;
  providerId?: string;
  priority: LabPriority;
  notes?: string;
  testIds: string[];
}) {
  const parsed = validateWalkInOrderInput(input);
  if (!parsed.ok) {
    return { ok: false as const, error: parsed.error };
  }

  try {
    await requirePermission("lab:order:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_walk_in_lab_order", {
      p_customer_id: parsed.data.customerId,
      p_full_name: parsed.data.fullName || undefined,
      p_phone: parsed.data.phone || undefined,
      p_customer_notes: parsed.data.customerNotes || undefined,
      p_provider_id: parsed.data.providerId,
      p_priority: parsed.data.priority,
      p_notes: parsed.data.notes || undefined,
      p_test_ids: parsed.data.testIds,
    });

    if (error || !data) {
      const message = error?.message ?? "";
      if (message === "invalid_name" || message === "invalid_phone") {
        return { ok: false as const, error: "Enter a valid walk-in customer name and phone." };
      }
      if (message === "invalid_customer") {
        return { ok: false as const, error: "That walk-in customer is no longer available." };
      }
      if (message === "invalid_provider") {
        return { ok: false as const, error: "Select a valid doctor or nurse." };
      }
      if (message === "invalid_test" || message === "select_at_least_one_test") {
        return { ok: false as const, error: "Select at least one active test from the catalog." };
      }
      return { ok: false as const, error: "Could not create the walk-in lab order. Try again." };
    }

    return { ok: true as const, orderId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create walk-in lab orders." };
  }
}

function transitionError(message: string, action: "start" | "cancel"): string {
  if (message === "invalid_order") return "That lab order is no longer available.";
  if (message === "invalid_status") {
    return action === "start"
      ? "Only a sample-collected order can start processing."
      : "This lab order can no longer be cancelled.";
  }
  if (message === "reason_required") return "Enter a cancellation reason.";
  if (message === "results_exist") {
    return "Results have already been entered, so this order cannot be cancelled.";
  }
  if (message === "not_authorized") {
    return action === "start"
      ? "You do not have permission to start lab processing."
      : "You do not have permission to cancel lab orders.";
  }
  return action === "start"
    ? "Could not start the lab order. Try again."
    : "Could not cancel the lab order. Try again.";
}

export async function startLabOrderForUi(input: { orderId: string }) {
  const parsed = labOrderStartSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Unknown lab order." };
  }

  try {
    await requirePermission("lab:sample:collect");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("start_lab_order", {
      p_order_id: parsed.data.orderId,
    });

    if (error || data !== true) {
      return {
        ok: false as const,
        error: transitionError(error?.message ?? "", "start"),
      };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to start lab processing." };
  }
}

export async function cancelLabOrderForUi(input: { orderId: string; reason: string }) {
  const parsed = labOrderCancelSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the cancellation details.",
    };
  }

  try {
    await requirePermission("lab:order:cancel");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("cancel_lab_order", {
      p_order_id: parsed.data.orderId,
      p_reason: parsed.data.reason,
    });

    if (error || data !== true) {
      return {
        ok: false as const,
        error: transitionError(error?.message ?? "", "cancel"),
      };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to cancel lab orders." };
  }
}

const specimenSchema = z.object({
  orderId: z.string().uuid("Unknown lab order."),
  sampleType: z.string().trim().max(40).optional(),
  overrideReason: z.string().trim().max(300).optional(),
});

export async function collectLabSpecimenForUi(input: {
  orderId: string;
  sampleType?: string;
  overrideReason?: string;
}) {
  const parsed = specimenSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Unknown lab order." };
  }

  try {
    await requirePermission("lab:sample:collect");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("collect_lab_specimen", {
      p_order_id: parsed.data.orderId,
      p_sample_type: parsed.data.sampleType || undefined,
      p_override_reason: parsed.data.overrideReason || undefined,
    });

    if (error || !data) {
      if (error?.message === "payment_required") {
        return {
          ok: false as const,
          error: "The lab order is unpaid. Collect payment first or record an override reason.",
          code: "payment_required" as const,
        };
      }
      if (error?.message === "not_authorized") {
        return {
          ok: false as const,
          error: "You do not have permission to release unpaid lab orders.",
        };
      }
      return { ok: false as const, error: error?.message || "Could not record the specimen." };
    }

    return { ok: true as const, specimenId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to record specimens." };
  }
}

export async function receiveLabSpecimenForUi(input: { specimenId: string }) {
  const parsed = z.object({ specimenId: z.string().uuid("Unknown specimen.") }).safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Unknown specimen." };
  }

  try {
    await requirePermission("lab:sample:collect");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("receive_lab_specimen", {
      p_specimen_id: parsed.data.specimenId,
    });

    if (error || data !== true) {
      return { ok: false as const, error: "Could not receive the specimen." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to receive specimens." };
  }
}

export async function rejectLabSpecimenForUi(input: { specimenId: string; reason: string }) {
  const parsed = z
    .object({
      specimenId: z.string().uuid("Unknown specimen."),
      reason: z.string().trim().min(1, "Enter a rejection reason.").max(300),
    })
    .safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the rejection details.",
    };
  }

  try {
    await requirePermission("lab:sample:reject");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("reject_lab_specimen", {
      p_specimen_id: parsed.data.specimenId,
      p_reason: parsed.data.reason,
    });

    if (error || data !== true) {
      return { ok: false as const, error: "Could not reject the specimen." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to reject specimens." };
  }
}

const resultInputSchema = z.object({
  orderId: z.string().uuid("Unknown lab order."),
  results: z
    .array(
      z.object({
        itemId: z.string().uuid("Unknown lab test."),
        resultValue: z
          .string()
          .trim()
          .min(1, "Enter a result value.")
          .max(500, "Use 500 characters or fewer."),
        flagOverride: z
          .enum(["normal", "high", "low", "critical", "abnormal", "unknown"])
          .optional(),
        overrideReason: z.string().trim().max(300).optional(),
      }),
    )
    .min(1, "Enter at least one result.")
    .max(100, "Enter 100 results or fewer."),
});

export async function saveLabResultsForUi(input: {
  orderId: string;
  results: {
    itemId: string;
    resultValue: string;
    flagOverride?: LabFlag;
    overrideReason?: string;
  }[];
}) {
  const parsed = resultInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the result details.",
    };
  }

  try {
    const context = await requirePermission("lab:result:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: items, error: itemsError } = await supabase
      .from("lab_order_items")
      .select("id")
      .eq("lab_order_id", parsed.data.orderId)
      .eq("hospital_id", context.hospitalId)
      .in(
        "id",
        parsed.data.results.map((result) => result.itemId),
      )
      .is("deleted_at", null);

    if (itemsError) {
      return { ok: false as const, error: "Could not load the lab tests. Try again." };
    }

    const validIds = new Set((items ?? []).map((item) => item.id));
    const saved: { itemId: string; flag: LabFlag }[] = [];

    for (const result of parsed.data.results) {
      if (!validIds.has(result.itemId)) continue;

      const { data, error } = await supabase.rpc("save_lab_result_by_test", {
        p_item_id: result.itemId,
        p_value: result.resultValue,
        p_flag_override: result.flagOverride,
        p_override_reason: result.overrideReason,
      });

      if (error) {
        return {
          ok: false as const,
          error:
            error.message === "flag_override_reason_required"
              ? "Enter a reason for overriding the flag."
              : "Could not save the results. Try again.",
        };
      }

      if (data) saved.push({ itemId: result.itemId, flag: asFlag(data) ?? "unknown" });
    }

    if (saved.length === 0) {
      return { ok: false as const, error: "No valid lab tests were selected." };
    }

    return { ok: true as const, saved: saved.length, results: saved };
  } catch {
    return { ok: false as const, error: "You do not have permission to save lab results." };
  }
}

const verifyInputSchema = z.object({
  orderId: z.string().uuid("Unknown lab order."),
});

export async function verifyLabOrderForUi(input: { orderId: string }) {
  const parsed = verifyInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Unknown lab order.",
    };
  }

  try {
    await requirePermission("lab:result:verify");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("verify_lab_order_with_policy", {
      p_order_id: parsed.data.orderId,
    });

    if (error) {
      return {
        ok: false as const,
        error:
          error.message === "second_verifier_required"
            ? "A second person must verify results this hospital requires independent verification."
            : "Could not verify the results. Try again.",
      };
    }

    if (!data || data < 1) {
      return { ok: false as const, error: "There are no unverified results for this order." };
    }

    return { ok: true as const, verified: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to verify lab results." };
  }
}

export async function listLabResultsInboxForUi() {
  try {
    const context = await requirePermission("lab:order:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_lab_results_inbox", { p_limit: 100 });

    if (error) {
      return { ok: false as const, error: "Could not load the results inbox. Try again." };
    }

    const items: LabInboxItemUi[] = (data ?? []).map((row) => ({
      itemId: row.item_id,
      orderId: row.lab_order_id,
      orderNumber: row.order_no,
      patientId: row.patient_id,
      patientName: row.patient_name,
      mrn: row.patient_mrn,
      testName: row.test_name,
      resultValue: row.result_value,
      resultUnit: row.result_unit,
      referenceRange: row.reference_range,
      flag: asFlag(row.flag),
      verifiedAt: row.verified_at,
      priority: priority(row.priority),
    }));

    return { ok: true as const, items };
  } catch {
    return { ok: false as const, error: "You do not have permission to view the results inbox." };
  }
}

export async function acknowledgeLabResultForUi(input: { itemId: string }) {
  const parsed = z.object({ itemId: z.string().uuid("Unknown result.") }).safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Unknown result." };
  }

  try {
    await requirePermission("lab:order:read");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("acknowledge_lab_item", {
      p_item_id: parsed.data.itemId,
    });

    if (error || data !== true) {
      return { ok: false as const, error: "Could not acknowledge the result." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to acknowledge results." };
  }
}
