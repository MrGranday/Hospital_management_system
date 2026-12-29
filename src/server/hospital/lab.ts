import "server-only";

import { requirePermission } from "@/server/auth/require-permission";
import { cancelUnpaidBill, createBillForModule } from "@/server/hospital/billing-service";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type LabOrderViewRow = {
  id: string;
  patientName: string;
  patientMrn: string;
  ageYears: number | null;
  sex: string | null;
  isWalkIn: boolean;
  billNo: string;
  billStatus: string;
  status: string;
  createdAt: string;
  items: Array<{
    id: string;
    testName: string;
    category: string;
    unit: string;
    normalRange: string;
    result: string;
    status: string;
  }>;
};

export type LabTestRow = {
  id: string;
  name: string;
  category: "lab" | "radiology";
  price_minor: number;
  unit: string;
  normal_range: string;
};

export async function getLabPageData(): Promise<{
  orders: LabOrderViewRow[];
  tests: LabTestRow[];
}> {
  const ctx = await requirePermission("lab:read");
  if (!ctx.hospitalId) return { orders: [], tests: [] };

  const supabase = await createSupabaseServerClient();

  const [
    { data: orders },
    { data: orderItems },
    { data: tests },
    { data: patients },
    { data: invoices },
  ] = await Promise.all([
    supabase
      .from("lab_orders")
      .select(
        "id, patient_id, visit_id, walk_in_name, walk_in_age, walk_in_sex, invoice_id, status, created_at",
      )
      .eq("hospital_id", ctx.hospitalId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("lab_order_items")
      .select("id, lab_order_id, test_id, result, status")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("lab_tests")
      .select("id, name, category, price_minor, unit, normal_range")
      .eq("hospital_id", ctx.hospitalId)
      .order("category")
      .order("name"),
    supabase
      .from("patients")
      .select("id, mrn, full_name, age_years, sex")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("invoices")
      .select("id, bill_no, status")
      .eq("hospital_id", ctx.hospitalId),
  ]);

  const testMap = new Map((tests ?? []).map((t) => [t.id, t]));
  const patientMap = new Map((patients ?? []).map((p) => [p.id, p]));
  const invMap = new Map((invoices ?? []).map((i) => [i.id, i]));

  const mappedOrders: LabOrderViewRow[] = (orders ?? []).map((o) => {
    const p = o.patient_id ? patientMap.get(o.patient_id) : null;
    const inv = o.invoice_id ? invMap.get(o.invoice_id) : null;
    return {
      id: o.id,
      patientName: p?.full_name ?? o.walk_in_name,
      patientMrn: p?.mrn ?? "",
      ageYears: p?.age_years ?? o.walk_in_age,
      sex: p?.sex ?? o.walk_in_sex,
      isWalkIn: !o.patient_id,
      billNo: inv?.bill_no ?? "",
      billStatus: inv?.status ?? "paid",
      status: o.status,
      createdAt: o.created_at,
      items: (orderItems ?? [])
        .filter((i) => i.lab_order_id === o.id)
        .map((i) => {
          const t = testMap.get(i.test_id);
          return {
            id: i.id,
            testName: t?.name ?? "Test",
            category: t?.category ?? "lab",
            unit: t?.unit ?? "",
            normalRange: t?.normal_range ?? "",
            result: i.result,
            status: i.status,
          };
        }),
    };
  });

  return {
    orders: mappedOrders,
    tests: (tests ?? []).map((t) => ({
      ...t,
      category: t.category === "radiology" ? "radiology" : "lab",
    })),
  };
}

export async function createWalkInLabOrder(input: {
  name: string;
  age: number;
  sex: "male" | "female";
  testIds: string[];
}): Promise<{ ok: true; orderId: string; billNo: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("lab_walkin:create");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (input.testIds.length === 0) return { ok: false, error: "Select at least one test." };
  const uniqueTestIds = [...new Set(input.testIds)];

  const hospitalId = ctx.hospitalId;
  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: tests } = await admin
    .from("lab_tests")
    .select("id, name, price_minor")
    .eq("hospital_id", hospitalId)
    .in("id", uniqueTestIds);

  if (!tests || tests.length !== uniqueTestIds.length) {
    return { ok: false, error: "One or more selected tests were not found in this hospital." };
  }

  let bill: Awaited<ReturnType<typeof createBillForModule>>;
  try {
    bill = await createBillForModule({
      hospitalId,
      actorUserId: ctx.userId,
      walkInName: input.name,
      category: "lab_walkin",
      lines: tests.map((t) => ({
        description: t.name,
        quantity: 1,
        unitPriceMinor: t.price_minor,
      })),
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to create bill." };
  }

  const { data: order, error: ordErr } = await admin
    .from("lab_orders")
    .insert({
      hospital_id: hospitalId,
      walk_in_name: input.name,
      walk_in_age: input.age,
      walk_in_sex: input.sex,
      invoice_id: bill.invoiceId,
      status: bill.totalMinor > 0 ? "waiting_payment" : "new",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (ordErr || !order) {
    await cancelUnpaidBill({
      hospitalId,
      actorUserId: ctx.userId,
      invoiceId: bill.invoiceId,
      reason: "Walk-in lab order creation failed",
    });
    return { ok: false, error: ordErr?.message ?? "Failed to create walk-in order." };
  }

  const { error: itemErr } = await admin.from("lab_order_items").insert(
    tests.map((t) => ({
      hospital_id: hospitalId,
      lab_order_id: order.id,
      test_id: t.id,
      status: "pending",
      created_by: ctx.userId,
    })),
  );

  if (itemErr) {
    await admin
      .from("lab_orders")
      .update({ status: "cancelled" })
      .eq("id", order.id)
      .eq("hospital_id", hospitalId);
    await cancelUnpaidBill({
      hospitalId,
      actorUserId: ctx.userId,
      invoiceId: bill.invoiceId,
      reason: "Walk-in lab order creation failed",
    });
    return { ok: false, error: itemErr.message };
  }
  return { ok: true, orderId: order.id, billNo: bill.billNo };
}

export async function saveLabResult(input: {
  orderId: string;
  itemId: string;
  resultText: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("lab:result:write");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (!input.resultText.trim()) return { ok: false, error: "Enter result text." };

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: order } = await admin
    .from("lab_orders")
    .select("id, invoice_id, visit_id")
    .eq("id", input.orderId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();
  if (!order) return { ok: false, error: "Order not found." };

  if (order.invoice_id) {
    const { data: inv } = await admin
      .from("invoices")
      .select("status")
      .eq("id", order.invoice_id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();

    // Check if IPD admission allows unpaid lab
    let isAdmitted = false;
    if (order.visit_id) {
      const { data: adm } = await admin
        .from("admissions")
        .select("id")
        .eq("visit_id", order.visit_id)
        .eq("hospital_id", ctx.hospitalId)
        .is("discharged_at", null)
        .maybeSingle();
      isAdmitted = Boolean(adm);
    }

    if (inv && inv.status !== "paid" && !isAdmitted) {
      return { ok: false, error: "Payment required at cashier before entering lab results." };
    }
  }

  const { data: updatedItem, error: updErr } = await admin
    .from("lab_order_items")
    .update({
      result: input.resultText.trim(),
      status: "done",
      result_by: ctx.userId,
      result_at: new Date().toISOString(),
    })
    .eq("id", input.itemId)
    .eq("lab_order_id", order.id)
    .eq("hospital_id", ctx.hospitalId)
    .select("id")
    .maybeSingle();

  if (updErr) return { ok: false, error: updErr.message };
  if (!updatedItem) return { ok: false, error: "Test item not found on this order." };

  const { data: remaining } = await admin
    .from("lab_order_items")
    .select("id")
    .eq("lab_order_id", order.id)
    .eq("hospital_id", ctx.hospitalId)
    .neq("status", "done");

  const nextOrderStatus = (remaining?.length ?? 0) === 0 ? "done" : "in_progress";
  await admin
    .from("lab_orders")
    .update({ status: nextOrderStatus })
    .eq("id", order.id)
    .eq("hospital_id", ctx.hospitalId);

  return { ok: true };
}

export async function saveLabTestCatalogItem(input: {
  id?: string;
  name: string;
  category: "lab" | "radiology";
  priceMinor: number;
  unit: string;
  normalRange: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("lab_tests:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const supabase = await createSupabaseServerClient();
  if (input.id) {
    const { data: updated, error } = await supabase
      .from("lab_tests")
      .update({
        name: input.name,
        category: input.category,
        price_minor: input.priceMinor,
        unit: input.unit,
        normal_range: input.normalRange,
      })
      .eq("id", input.id)
      .eq("hospital_id", ctx.hospitalId)
      .select("id")
      .maybeSingle();

    if (error) return { ok: false, error: error.message };
    if (!updated) return { ok: false, error: "Test not found in this hospital." };
    return { ok: true };
  }

  const { error } = await supabase.from("lab_tests").insert({
    hospital_id: ctx.hospitalId,
    name: input.name,
    category: input.category,
    price_minor: input.priceMinor,
    unit: input.unit,
    normal_range: input.normalRange,
    created_by: ctx.userId,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
