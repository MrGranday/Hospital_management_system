import "server-only";

import { createSupabaseAdminClient } from "@/server/supabase/admin";

export type BillCategory =
  | "appointment"
  | "pharmacy_patient"
  | "pharmacy_walkin"
  | "lab_patient"
  | "lab_walkin"
  | "bed_stay"
  | "other";

export type BillLineInput = {
  description: string;
  quantity: number;
  unitPriceMinor: number;
};

async function isHospitalNumberTaken(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  hospitalId: string,
  counterKey: "patient_mrn" | "bill_no",
  candidate: string,
): Promise<boolean> {
  const result =
    counterKey === "patient_mrn"
      ? await admin
          .from("patients")
          .select("id")
          .eq("hospital_id", hospitalId)
          .eq("mrn", candidate)
          .maybeSingle()
      : await admin
          .from("invoices")
          .select("id")
          .eq("hospital_id", hospitalId)
          .eq("bill_no", candidate)
          .maybeSingle();

  if (result.error) throw new Error(result.error.message);
  return Boolean(result.data);
}

export async function nextHospitalNumber(
  hospitalId: string,
  counterKey: "patient_mrn" | "bill_no",
  prefix: string,
): Promise<string> {
  const admin = createSupabaseAdminClient();

  for (let attempt = 0; attempt < 100; attempt++) {
    const { data: existing } = await admin
      .from("hospital_counters")
      .select("value")
      .eq("hospital_id", hospitalId)
      .eq("counter_key", counterKey)
      .maybeSingle();

    if (!existing) {
      const candidate = `${prefix}-1001`;
      const { error: insertErr } = await admin.from("hospital_counters").insert({
        hospital_id: hospitalId,
        counter_key: counterKey,
        value: 1001,
      });
      if (!insertErr) {
        if (!(await isHospitalNumberTaken(admin, hospitalId, counterKey, candidate))) {
          return candidate;
        }
        continue;
      }
      if (insertErr.code !== "23505") throw new Error(insertErr.message);
      continue;
    }

    const currentValue = Math.max(1000, Number(existing.value));
    const nextVal = currentValue + 1;
    const { data: updated, error: updateErr } = await admin
      .from("hospital_counters")
      .update({ value: nextVal })
      .eq("hospital_id", hospitalId)
      .eq("counter_key", counterKey)
      .eq("value", existing.value)
      .select("value")
      .maybeSingle();

    if (updateErr) throw new Error(updateErr.message);
    if (!updated) continue;

    const candidate = `${prefix}-${nextVal}`;
    if (!(await isHospitalNumberTaken(admin, hospitalId, counterKey, candidate))) {
      return candidate;
    }
  }

  throw new Error("Could not allocate a unique hospital number. Please try again.");
}

export async function createBillForModule(input: {
  hospitalId: string;
  actorUserId: string;
  patientId?: string | null;
  walkInName?: string;
  visitId?: string | null;
  category: BillCategory;
  lines: BillLineInput[];
}): Promise<{ invoiceId: string; billNo: string; totalMinor: number }> {
  const admin = createSupabaseAdminClient(input.actorUserId);
  const billNo = await nextHospitalNumber(input.hospitalId, "bill_no", "B");

  const totalMinor = input.lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPriceMinor,
    0,
  );
  const status = totalMinor === 0 ? "paid" : "unpaid";

  const { data: invoice, error: invErr } = await admin
    .from("invoices")
    .insert({
      hospital_id: input.hospitalId,
      bill_no: billNo,
      patient_id: input.patientId ?? null,
      walk_in_name: input.walkInName ?? "",
      visit_id: input.visitId ?? null,
      category: input.category,
      total_minor: totalMinor,
      discount_minor: 0,
      paid_minor: 0,
      status,
      created_by: input.actorUserId,
    })
    .select("id")
    .single();

  if (invErr || !invoice) {
    throw new Error(invErr?.message ?? "Failed to create bill.");
  }

  if (input.lines.length > 0) {
    const { error: linesErr } = await admin.from("invoice_lines").insert(
      input.lines.map((line) => ({
        hospital_id: input.hospitalId,
        invoice_id: invoice.id,
        category: input.category,
        description: line.description,
        quantity: line.quantity,
        unit_price_minor: line.unitPriceMinor,
        line_total_minor: line.quantity * line.unitPriceMinor,
        created_by: input.actorUserId,
      })),
    );
    if (linesErr) {
      await admin
        .from("invoices")
        .update({
          status: "cancelled",
          cancel_reason: "Bill creation failed",
          cancelled_at: new Date().toISOString(),
          cancelled_by: input.actorUserId,
        })
        .eq("id", invoice.id)
        .eq("hospital_id", input.hospitalId);
      throw new Error(linesErr.message);
    }
  }

  return { invoiceId: invoice.id, billNo, totalMinor };
}

export async function cancelUnpaidBill(input: {
  hospitalId: string;
  actorUserId: string;
  invoiceId: string;
  reason: string;
}): Promise<void> {
  const admin = createSupabaseAdminClient(input.actorUserId);
  const { data: inv } = await admin
    .from("invoices")
    .select("id, paid_minor, status")
    .eq("id", input.invoiceId)
    .eq("hospital_id", input.hospitalId)
    .maybeSingle();

  if (!inv || inv.status === "cancelled" || inv.paid_minor > 0) return;

  await admin
    .from("invoices")
    .update({
      status: "cancelled",
      cancel_reason: input.reason || "Order cancelled",
      cancelled_at: new Date().toISOString(),
      cancelled_by: input.actorUserId,
    })
    .eq("id", inv.id)
    .eq("hospital_id", input.hospitalId);
}
