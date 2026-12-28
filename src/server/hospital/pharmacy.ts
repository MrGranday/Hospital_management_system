import "server-only";

import { calculateInvoiceStatus } from "@/lib/billing/refund-math";
import { allocatePartialFill } from "@/lib/pharmacy/partial-fill";
import { todayInTimeZone } from "@/lib/time/hospital-time";
import { requirePermission } from "@/server/auth/require-permission";
import { cancelUnpaidBill, createBillForModule } from "@/server/hospital/billing-service";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type PharmacyPageData = {
  prescriptions: Array<{
    id: string;
    patientName: string;
    patientMrn: string;
    status: string;
    billNo: string;
    billStatus: string;
    createdAt: string;
    items: Array<{
      id: string;
      medicine_id: string | null;
      medicine_name: string;
      dose: string;
      frequency: string;
      days: number;
      quantity: number;
      status: string;
    }>;
  }>;
  walkInSales: Array<{
    id: string;
    walk_in_name: string;
    walk_in_phone: string;
    status: string;
    billNo: string;
    billStatus: string;
    totalMinor: number;
    created_at: string;
    items: Array<{
      id: string;
      item_id: string;
      item_name: string;
      quantity: number;
      unit_price_minor: number;
    }>;
  }>;
  medicines: Array<{
    id: string;
    brand_name: string;
    generic_name: string;
    form: string;
    strength: string;
    sale_price_minor: number;
    low_stock_level: number;
    validStock: number;
    expiredStock: number;
    nearestExpiry: string | null;
  }>;
};

export async function getPharmacyPageData(): Promise<PharmacyPageData> {
  const ctx = await requirePermission("pharmacy:read");
  if (!ctx.hospitalId) return { prescriptions: [], walkInSales: [], medicines: [] };

  const supabase = await createSupabaseServerClient();
  const { data: hospital } = await supabase
    .from("hospitals")
    .select("timezone")
    .eq("id", ctx.hospitalId)
    .maybeSingle();
  const today = todayInTimeZone(hospital?.timezone ?? undefined);

  const [
    { data: rxs },
    { data: rxItems },
    { data: sales },
    { data: saleItems },
    { data: items },
    { data: batches },
    { data: patients },
    { data: invoices },
  ] = await Promise.all([
    supabase
      .from("prescriptions")
      .select("id, patient_id, invoice_id, status, created_at")
      .eq("hospital_id", ctx.hospitalId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("prescription_items")
      .select("id, prescription_id, medicine_id, medicine_name, dose, frequency, days, quantity, status")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("pharmacy_sales")
      .select("id, walk_in_name, walk_in_phone, invoice_id, status, created_at")
      .eq("hospital_id", ctx.hospitalId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("pharmacy_sale_items")
      .select("id, sale_id, item_id, quantity, unit_price_minor")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("items")
      .select("id, brand_name, generic_name, form, strength, sale_price_minor, low_stock_level")
      .eq("hospital_id", ctx.hospitalId)
      .order("brand_name"),
    supabase
      .from("item_batches")
      .select("id, item_id, quantity, expiry_date")
      .eq("hospital_id", ctx.hospitalId)
      .gt("quantity", 0),
    supabase
      .from("patients")
      .select("id, mrn, full_name")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("invoices")
      .select("id, bill_no, status, total_minor")
      .eq("hospital_id", ctx.hospitalId),
  ]);

  const patientMap = new Map((patients ?? []).map((p) => [p.id, p]));
  const invMap = new Map((invoices ?? []).map((i) => [i.id, i]));
  const itemMap = new Map((items ?? []).map((i) => [i.id, i]));

  const medicines = (items ?? []).map((m) => {
    const mBatches = (batches ?? []).filter((b) => b.item_id === m.id);
    const valid = mBatches.filter((b) => b.expiry_date >= today);
    const expired = mBatches.filter((b) => b.expiry_date < today);
    const validStock = valid.reduce((s, b) => s + b.quantity, 0);
    const expiredStock = expired.reduce((s, b) => s + b.quantity, 0);
    const nearestExpiry =
      valid.length > 0
        ? (valid.map((b) => b.expiry_date).sort()[0] ?? null)
        : expired.length > 0
          ? (expired.map((b) => b.expiry_date).sort()[0] ?? null)
          : null;

    return {
      ...m,
      validStock,
      expiredStock,
      nearestExpiry,
    };
  });

  return {
    prescriptions: (rxs ?? []).map((rx) => {
      const p = patientMap.get(rx.patient_id);
      const inv = rx.invoice_id ? invMap.get(rx.invoice_id) : null;
      return {
        id: rx.id,
        patientName: p?.full_name ?? "Unknown",
        patientMrn: p?.mrn ?? "",
        status: rx.status,
        billNo: inv?.bill_no ?? "",
        billStatus: inv?.status ?? "paid",
        createdAt: rx.created_at,
        items: (rxItems ?? []).filter((i) => i.prescription_id === rx.id),
      };
    }),
    walkInSales: (sales ?? []).map((s) => {
      const inv = s.invoice_id ? invMap.get(s.invoice_id) : null;
      return {
        id: s.id,
        walk_in_name: s.walk_in_name,
        walk_in_phone: s.walk_in_phone,
        status: s.status,
        billNo: inv?.bill_no ?? "",
        billStatus: inv?.status ?? "unpaid",
        totalMinor: inv?.total_minor ?? 0,
        created_at: s.created_at,
        items: (saleItems ?? [])
          .filter((si) => si.sale_id === s.id)
          .map((si) => ({
            ...si,
            item_name: itemMap.get(si.item_id)?.brand_name ?? "Medicine",
          })),
      };
    }),
    medicines,
  };
}

type StockLine = {
  itemId: string;
  quantity: number;
  label: string;
  note: string;
};

type StockRollbackState = {
  batches: Array<{ id: string; originalQuantity: number; remainingQuantity: number }>;
  movementIds: string[];
};

type StockDeductionResult =
  | { ok: true; firstBatchIds: string[]; rollback: StockRollbackState }
  | { ok: false; error: string };

async function rollbackStockDeduction(
  hospitalId: string,
  rollback: StockRollbackState,
): Promise<void> {
  const admin = createSupabaseAdminClient();
  for (const batch of rollback.batches) {
    await admin
      .from("item_batches")
      .update({ quantity: batch.originalQuantity })
      .eq("id", batch.id)
      .eq("hospital_id", hospitalId)
      .eq("quantity", batch.remainingQuantity);
  }
  if (rollback.movementIds.length > 0) {
    await admin
      .from("stock_movements")
      .delete()
      .eq("hospital_id", hospitalId)
      .in("id", rollback.movementIds);
  }
}

async function deductStockLinesFefo(input: {
  hospitalId: string;
  actorUserId: string;
  movementType: "dispense" | "sale";
  lines: StockLine[];
}): Promise<StockDeductionResult> {
  const emptyRollback: StockRollbackState = { batches: [], movementIds: [] };
  if (input.lines.length === 0) {
    return { ok: true, firstBatchIds: [], rollback: emptyRollback };
  }

  const admin = createSupabaseAdminClient();
  const { data: hospital } = await admin
    .from("hospitals")
    .select("timezone")
    .eq("id", input.hospitalId)
    .maybeSingle();
  const today = todayInTimeZone(hospital?.timezone ?? undefined);

  const itemIds = [...new Set(input.lines.map((line) => line.itemId))];
  const { data: batches, error: batchErr } = await admin
    .from("item_batches")
    .select("id, item_id, quantity, expiry_date")
    .eq("hospital_id", input.hospitalId)
    .in("item_id", itemIds)
    .gt("quantity", 0)
    .gte("expiry_date", today)
    .order("expiry_date", { ascending: true })
    .order("id", { ascending: true });
  if (batchErr) return { ok: false, error: batchErr.message };

  type BatchState = {
    id: string;
    itemId: string;
    originalQuantity: number;
    remainingQuantity: number;
  };
  const statesByItem = new Map<string, BatchState[]>();
  for (const batch of batches ?? []) {
    const arr = statesByItem.get(batch.item_id) ?? [];
    arr.push({
      id: batch.id,
      itemId: batch.item_id,
      originalQuantity: batch.quantity,
      remainingQuantity: batch.quantity,
    });
    statesByItem.set(batch.item_id, arr);
  }

  const firstBatchIds: string[] = [];
  const movementRows: Array<{
    hospital_id: string;
    item_id: string;
    batch_id: string;
    quantity_change: number;
    movement_type: "dispense" | "sale";
    note: string;
    created_by: string;
  }> = [];

  for (const line of input.lines) {
    const states = statesByItem.get(line.itemId) ?? [];
    const available = states.reduce((sum, state) => sum + state.remainingQuantity, 0);
    if (available < line.quantity) {
      return {
        ok: false,
        error: `Insufficient non-expired stock for ${line.label} (available: ${available}, needed: ${line.quantity}). Expired batches are blocked.`,
      };
    }

    let remaining = line.quantity;
    let firstBatchId = "";
    for (const state of states) {
      if (remaining <= 0) break;
      const take = Math.min(state.remainingQuantity, remaining);
      if (take <= 0) continue;
      if (!firstBatchId) firstBatchId = state.id;
      state.remainingQuantity -= take;
      remaining -= take;
      movementRows.push({
        hospital_id: input.hospitalId,
        item_id: line.itemId,
        batch_id: state.id,
        quantity_change: -take,
        movement_type: input.movementType,
        note: line.note,
        created_by: input.actorUserId,
      });
    }
    firstBatchIds.push(firstBatchId);
  }

  const changedStates: BatchState[] = [];
  for (const states of statesByItem.values()) {
    for (const state of states) {
      if (state.remainingQuantity !== state.originalQuantity) {
        changedStates.push(state);
      }
    }
  }

  const applied: BatchState[] = [];
  for (const state of changedStates) {
    const { data: updated, error } = await admin
      .from("item_batches")
      .update({ quantity: state.remainingQuantity })
      .eq("id", state.id)
      .eq("hospital_id", input.hospitalId)
      .eq("quantity", state.originalQuantity)
      .select("id")
      .maybeSingle();

    if (error || !updated) {
      for (const prev of applied) {
        await admin
          .from("item_batches")
          .update({ quantity: prev.originalQuantity })
          .eq("id", prev.id)
          .eq("hospital_id", input.hospitalId)
          .eq("quantity", prev.remainingQuantity);
      }
      return {
        ok: false,
        error: error?.message ?? "Stock changed while dispensing. Please refresh and try again.",
      };
    }
    applied.push(state);
  }

  const { data: movementData, error: movementErr } = await admin
    .from("stock_movements")
    .insert(movementRows)
    .select("id");
  if (movementErr) {
    for (const prev of applied) {
      await admin
        .from("item_batches")
        .update({ quantity: prev.originalQuantity })
        .eq("id", prev.id)
        .eq("hospital_id", input.hospitalId)
        .eq("quantity", prev.remainingQuantity);
    }
    return { ok: false, error: movementErr.message };
  }

  return {
    ok: true,
    firstBatchIds,
    rollback: {
      batches: applied.map((state) => ({
        id: state.id,
        originalQuantity: state.originalQuantity,
        remainingQuantity: state.remainingQuantity,
      })),
      movementIds: (movementData ?? []).map((row) => row.id),
    },
  };
}

export async function adjustPrescriptionToAvailableStock(
  prescriptionId: string,
): Promise<
  | { ok: true; reduced: number; removed: number; newTotalMinor: number }
  | { ok: false; error: string }
> {
  const ctx = await requirePermission("pharmacy:dispense");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  const hospitalId = ctx.hospitalId;

  const admin = createSupabaseAdminClient();
  const { data: rx } = await admin
    .from("prescriptions")
    .select("id, invoice_id, status")
    .eq("id", prescriptionId)
    .eq("hospital_id", hospitalId)
    .maybeSingle();

  if (!rx) return { ok: false, error: "Prescription not found." };
  if (rx.status === "cancelled") return { ok: false, error: "Prescription was cancelled." };
  if (rx.status === "dispensed") return { ok: false, error: "Already dispensed." };
  if (!rx.invoice_id) return { ok: false, error: "Prescription has no medicine bill to adjust." };

  const { data: invoice } = await admin
    .from("invoices")
    .select("id, total_minor, discount_minor, paid_minor, status")
    .eq("id", rx.invoice_id)
    .eq("hospital_id", hospitalId)
    .maybeSingle();

  if (!invoice) return { ok: false, error: "Prescription bill not found." };
  if (invoice.status === "cancelled") return { ok: false, error: "Prescription bill was cancelled." };
  if (invoice.paid_minor > 0 || invoice.status === "partial") {
    return {
      ok: false,
      error: "Bill already has payments. Use the cashier refund flow instead of changing items.",
    };
  }

  const { data: items } = await admin
    .from("prescription_items")
    .select("id, medicine_id, medicine_name, dose, quantity, status")
    .eq("prescription_id", rx.id)
    .eq("hospital_id", hospitalId)
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  const pendingItems = items ?? [];
  const stockItems = pendingItems.filter((item) => item.medicine_id);
  if (stockItems.length === 0) {
    return { ok: false, error: "This prescription has no stocked medicines to adjust." };
  }

  const { data: hospital } = await admin
    .from("hospitals")
    .select("timezone")
    .eq("id", hospitalId)
    .maybeSingle();
  const today = todayInTimeZone(hospital?.timezone ?? undefined);

  const itemIds = [...new Set(stockItems.map((item) => item.medicine_id!))];
  const [{ data: batches }, { data: catalog }] = await Promise.all([
    admin
      .from("item_batches")
      .select("item_id, quantity")
      .eq("hospital_id", hospitalId)
      .in("item_id", itemIds)
      .gt("quantity", 0)
      .gte("expiry_date", today),
    admin
      .from("items")
      .select("id, brand_name")
      .eq("hospital_id", hospitalId)
      .in("id", itemIds),
  ]);

  const availableByItem = new Map<string, number>();
  for (const batch of batches ?? []) {
    availableByItem.set(
      batch.item_id,
      (availableByItem.get(batch.item_id) ?? 0) + batch.quantity,
    );
  }
  const brandByItem = new Map((catalog ?? []).map((m) => [m.id, m.brand_name]));

  type ItemChange =
    | { kind: "reduce"; id: string; originalQuantity: number; newQuantity: number; description: string }
    | { kind: "cancel"; id: string; originalQuantity: number; description: string };

  const changes: ItemChange[] = [];
  let reduced = 0;
  let removed = 0;
  const decisions = allocatePartialFill(
    stockItems.map((item) => ({
      id: item.id,
      medicineId: item.medicine_id!,
      quantity: item.quantity,
    })),
    Object.fromEntries(availableByItem),
  );
  for (const decision of decisions) {
    const item = stockItems.find((i) => i.id === decision.id)!;
    const description = `${brandByItem.get(item.medicine_id!) ?? item.medicine_name} (${item.dose})`;
    if (decision.newQuantity === null) {
      changes.push({
        kind: "cancel",
        id: item.id,
        originalQuantity: item.quantity,
        description,
      });
      removed += 1;
    } else if (decision.newQuantity < item.quantity) {
      changes.push({
        kind: "reduce",
        id: item.id,
        originalQuantity: item.quantity,
        newQuantity: decision.newQuantity,
        description,
      });
      reduced += 1;
    }
  }

  if (changes.length === 0) {
    return {
      ok: true,
      reduced: 0,
      removed: 0,
      newTotalMinor: invoice.total_minor,
    };
  }

  const appliedItemChanges: ItemChange[] = [];
  const rollbackItems = async () => {
    for (const change of appliedItemChanges) {
      await admin
        .from("prescription_items")
        .update({ status: "pending", quantity: change.originalQuantity })
        .eq("id", change.id)
        .eq("hospital_id", hospitalId);
    }
  };

  for (const change of changes) {
    const patch =
      change.kind === "cancel"
        ? { status: "cancelled" }
        : { quantity: change.newQuantity };
    const { data: updatedItem, error: itemErr } = await admin
      .from("prescription_items")
      .update(patch)
      .eq("id", change.id)
      .eq("hospital_id", hospitalId)
      .eq("status", "pending")
      .eq("quantity", change.originalQuantity)
      .select("id")
      .maybeSingle();

    if (itemErr || !updatedItem) {
      await rollbackItems();
      return {
        ok: false,
        error: itemErr?.message ?? "Prescription changed while adjusting. Please refresh and try again.",
      };
    }
    appliedItemChanges.push(change);
  }

  const { data: lines } = await admin
    .from("invoice_lines")
    .select(
      "id, hospital_id, invoice_id, category, description, quantity, unit_price_minor, line_total_minor, created_at, created_by",
    )
    .eq("invoice_id", invoice.id)
    .eq("hospital_id", hospitalId);

  type LineChange =
    | { kind: "update"; id: string; originalQuantity: number; originalTotal: number }
    | { kind: "delete"; row: NonNullable<typeof lines>[number] };

  const appliedLineChanges: LineChange[] = [];
  const rollbackLines = async () => {
    for (const change of appliedLineChanges) {
      if (change.kind === "update") {
        await admin
          .from("invoice_lines")
          .update({
            quantity: change.originalQuantity,
            line_total_minor: change.originalTotal,
          })
          .eq("id", change.id)
          .eq("hospital_id", hospitalId);
      } else {
        await admin.from("invoice_lines").insert({
          hospital_id: change.row.hospital_id,
          invoice_id: change.row.invoice_id,
          category: change.row.category,
          description: change.row.description,
          quantity: change.row.quantity,
          unit_price_minor: change.row.unit_price_minor,
          line_total_minor: change.row.line_total_minor,
          created_at: change.row.created_at,
          created_by: change.row.created_by,
        });
      }
    }
  };

  let newTotal = invoice.total_minor;
  const usedLineIds = new Set<string>();
  for (const change of changes) {
    const line = (lines ?? []).find(
      (l) =>
        !usedLineIds.has(l.id) &&
        l.description === change.description &&
        l.quantity === change.originalQuantity,
    );
    if (!line) {
      await rollbackLines();
      await rollbackItems();
      return {
        ok: false,
        error: `Could not find the bill line for ${change.description}. Please ask an admin to review the bill.`,
      };
    }
    usedLineIds.add(line.id);

    if (change.kind === "cancel") {
      const { error: delErr } = await admin
        .from("invoice_lines")
        .delete()
        .eq("id", line.id)
        .eq("hospital_id", hospitalId);
      if (delErr) {
        await rollbackLines();
        await rollbackItems();
        return { ok: false, error: delErr.message };
      }
      appliedLineChanges.push({ kind: "delete", row: line });
      newTotal -= line.line_total_minor;
    } else {
      const newLineTotal = change.newQuantity * line.unit_price_minor;
      const { data: updatedLine, error: lineErr } = await admin
        .from("invoice_lines")
        .update({
          quantity: change.newQuantity,
          line_total_minor: newLineTotal,
        })
        .eq("id", line.id)
        .eq("hospital_id", hospitalId)
        .eq("quantity", line.quantity)
        .select("id")
        .maybeSingle();
      if (lineErr || !updatedLine) {
        await rollbackLines();
        await rollbackItems();
        return {
          ok: false,
          error: lineErr?.message ?? "Bill changed while adjusting. Please refresh and try again.",
        };
      }
      appliedLineChanges.push({
        kind: "update",
        id: line.id,
        originalQuantity: line.quantity,
        originalTotal: line.line_total_minor,
      });
      newTotal += change.newQuantity * line.unit_price_minor - line.line_total_minor;
    }
  }

  newTotal = Math.max(0, newTotal);
  if (invoice.discount_minor > newTotal) {
    await rollbackLines();
    await rollbackItems();
    return {
      ok: false,
      error: "Bill discount is larger than the remaining total. Ask an admin to review the discount.",
    };
  }

  const newStatus = calculateInvoiceStatus(newTotal, invoice.discount_minor, 0);
  const { data: updatedInvoice, error: invErr } = await admin
    .from("invoices")
    .update({ total_minor: newTotal, status: newStatus })
    .eq("id", invoice.id)
    .eq("hospital_id", hospitalId)
    .eq("total_minor", invoice.total_minor)
    .eq("status", invoice.status)
    .select("id")
    .maybeSingle();

  if (invErr || !updatedInvoice) {
    await rollbackLines();
    await rollbackItems();
    return {
      ok: false,
      error: invErr?.message ?? "Bill changed while adjusting. Please refresh and try again.",
    };
  }

  const { data: remainingItems } = await admin
    .from("prescription_items")
    .select("id")
    .eq("prescription_id", rx.id)
    .eq("hospital_id", hospitalId)
    .eq("status", "pending");
  const nextRxStatus = (remainingItems?.length ?? 0) === 0 ? "cancelled" : newTotal > 0 ? "waiting_payment" : "ready";
  const { error: rxErr } = await admin
    .from("prescriptions")
    .update({ status: nextRxStatus })
    .eq("id", rx.id)
    .eq("hospital_id", hospitalId);

  if (rxErr) {
    await admin
      .from("invoices")
      .update({ total_minor: invoice.total_minor, status: invoice.status })
      .eq("id", invoice.id)
      .eq("hospital_id", hospitalId);
    await rollbackLines();
    await rollbackItems();
    return { ok: false, error: rxErr.message };
  }

  return { ok: true, reduced, removed, newTotalMinor: newTotal };
}

export async function dispensePrescription(
  prescriptionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("pharmacy:dispense");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  const hospitalId = ctx.hospitalId;

  const admin = createSupabaseAdminClient();
  const { data: rx } = await admin
    .from("prescriptions")
    .select("id, visit_id, invoice_id, status")
    .eq("id", prescriptionId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!rx) return { ok: false, error: "Prescription not found." };
  if (rx.status === "cancelled") return { ok: false, error: "Prescription was cancelled." };
  if (rx.status === "dispensed") return { ok: false, error: "Already dispensed." };

  if (rx.invoice_id) {
    const { data: inv } = await admin
      .from("invoices")
      .select("status")
      .eq("id", rx.invoice_id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();

    if (inv?.status === "cancelled") return { ok: false, error: "Prescription bill was cancelled." };

    const { data: adm } = await admin
      .from("admissions")
      .select("id")
      .eq("visit_id", rx.visit_id)
      .eq("hospital_id", ctx.hospitalId)
      .is("discharged_at", null)
      .maybeSingle();

    if (inv && inv.status !== "paid" && !adm) {
      return { ok: false, error: "Patient must pay at cashier before dispensing." };
    }
  }

  const previousStatus = rx.status;
  const { data: claimed, error: claimErr } = await admin
    .from("prescriptions")
    .update({ status: "dispensed" })
    .eq("id", rx.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", previousStatus)
    .select("id")
    .maybeSingle();
  if (claimErr) return { ok: false, error: claimErr.message };
  if (!claimed) return { ok: false, error: "Prescription is already being dispensed." };

  const revertClaim = async () => {
    await admin
      .from("prescriptions")
      .update({ status: previousStatus })
      .eq("id", rx.id)
      .eq("hospital_id", hospitalId)
      .eq("status", "dispensed");
  };

  const { data: items } = await admin
    .from("prescription_items")
    .select("id, medicine_id, medicine_name, quantity, status")
    .eq("prescription_id", rx.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", "pending");

  const pendingItems = items ?? [];
  if (pendingItems.length === 0) {
    await revertClaim();
    return { ok: false, error: "Prescription has no pending items to dispense." };
  }
  const stockItems = pendingItems.filter((item) => item.medicine_id);
  const stockResult = await deductStockLinesFefo({
    hospitalId: ctx.hospitalId,
    actorUserId: ctx.userId,
    movementType: "dispense",
    lines: stockItems.map((item) => ({
      itemId: item.medicine_id!,
      quantity: item.quantity,
      label: item.medicine_name,
      note: `Rx ${rx.id}`,
    })),
  });
  if (!stockResult.ok) {
    await revertClaim();
    return stockResult;
  }

  const failAfterStock = async (error: string) => {
    if (pendingItems.length > 0) {
      await admin
        .from("prescription_items")
        .update({ status: "pending" })
        .eq("prescription_id", rx.id)
        .eq("hospital_id", hospitalId)
        .in(
          "id",
          pendingItems.map((item) => item.id),
        );
    }
    await rollbackStockDeduction(hospitalId, stockResult.rollback);
    await revertClaim();
    return { ok: false as const, error };
  };

  if (pendingItems.length > 0) {
    const { error: itemsErr } = await admin
      .from("prescription_items")
      .update({ status: "dispensed" })
      .eq("prescription_id", rx.id)
      .eq("hospital_id", hospitalId)
      .eq("status", "pending");
    if (itemsErr) return failAfterStock(itemsErr.message);
  }

  if (stockItems.length > 0) {
    const { error: dispErr } = await admin.from("dispensations").insert(
      stockItems.map((item, index) => ({
        hospital_id: hospitalId,
        prescription_id: rx.id,
        prescription_item_id: item.id,
        batch_id: stockResult.firstBatchIds[index]!,
        quantity: item.quantity,
        created_by: ctx.userId,
      })),
    );
    if (dispErr) return failAfterStock(dispErr.message);
  }

  return { ok: true };
}

export async function createWalkInPharmacySale(input: {
  name: string;
  phone: string;
  items: Array<{ itemId: string; quantity: number }>;
}): Promise<{ ok: true; saleId: string; billNo: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("pharmacy_sales:create");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (input.items.length === 0) return { ok: false, error: "Add at least one medicine." };

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return { ok: false, error: "Quantity must be a positive whole number." };
    }
    quantities.set(item.itemId, (quantities.get(item.itemId) ?? 0) + item.quantity);
  }
  const itemIds = [...quantities.keys()];

  const hospitalId = ctx.hospitalId;
  const admin = createSupabaseAdminClient();
  const { data: catalog } = await admin
    .from("items")
    .select("id, brand_name, sale_price_minor")
    .eq("hospital_id", hospitalId)
    .in("id", itemIds);

  const map = new Map((catalog ?? []).map((c) => [c.id, c]));
  if (map.size !== itemIds.length) {
    return { ok: false, error: "One or more medicines were not found in this hospital." };
  }

  const lines = itemIds.map((itemId) => {
    const m = map.get(itemId)!;
    return {
      itemId,
      medicine: m,
      quantity: quantities.get(itemId)!,
    };
  });

  let bill: Awaited<ReturnType<typeof createBillForModule>>;
  try {
    bill = await createBillForModule({
      hospitalId,
      actorUserId: ctx.userId,
      walkInName: input.name,
      category: "pharmacy_walkin",
      lines: lines.map((line) => ({
        description: line.medicine.brand_name,
        quantity: line.quantity,
        unitPriceMinor: line.medicine.sale_price_minor,
      })),
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to create bill." };
  }

  const { data: sale, error: saleErr } = await admin
    .from("pharmacy_sales")
    .insert({
      hospital_id: hospitalId,
      walk_in_name: input.name,
      walk_in_phone: input.phone,
      invoice_id: bill.invoiceId,
      status: bill.totalMinor > 0 ? "waiting_payment" : "paid",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (saleErr || !sale) {
    await cancelUnpaidBill({
      hospitalId,
      actorUserId: ctx.userId,
      invoiceId: bill.invoiceId,
      reason: "Walk-in sale creation failed",
    });
    return { ok: false, error: saleErr?.message ?? "Failed to create walk-in sale." };
  }

  const { error: itemsErr } = await admin.from("pharmacy_sale_items").insert(
    lines.map((line) => ({
      hospital_id: hospitalId,
      sale_id: sale.id,
      item_id: line.itemId,
      quantity: line.quantity,
      unit_price_minor: line.medicine.sale_price_minor,
      line_total_minor: line.quantity * line.medicine.sale_price_minor,
      created_by: ctx.userId,
    })),
  );

  if (itemsErr) {
    await admin
      .from("pharmacy_sales")
      .update({ status: "cancelled" })
      .eq("id", sale.id)
      .eq("hospital_id", hospitalId);
    await cancelUnpaidBill({
      hospitalId,
      actorUserId: ctx.userId,
      invoiceId: bill.invoiceId,
      reason: "Walk-in sale creation failed",
    });
    return { ok: false, error: itemsErr.message };
  }

  return { ok: true, saleId: sale.id, billNo: bill.billNo };
}

export async function handOverWalkInSale(
  saleId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("pharmacy:dispense");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();
  const { data: sale } = await admin
    .from("pharmacy_sales")
    .select("id, invoice_id, status")
    .eq("id", saleId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!sale) return { ok: false, error: "Sale not found." };
  if (sale.status === "cancelled") return { ok: false, error: "Sale was cancelled." };
  if (sale.status === "handed_over") return { ok: false, error: "Already handed over." };

  if (sale.invoice_id) {
    const { data: inv } = await admin
      .from("invoices")
      .select("status")
      .eq("id", sale.invoice_id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (inv && inv.status !== "paid") {
      return { ok: false, error: "Customer must pay at cashier before handover." };
    }
  }

  const previousStatus = sale.status;
  const { data: claimed, error: claimErr } = await admin
    .from("pharmacy_sales")
    .update({ status: "handed_over" })
    .eq("id", sale.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", previousStatus)
    .select("id")
    .maybeSingle();
  if (claimErr) return { ok: false, error: claimErr.message };
  if (!claimed) return { ok: false, error: "Sale is already being handed over." };

  const { data: items } = await admin
    .from("pharmacy_sale_items")
    .select("id, item_id, quantity")
    .eq("sale_id", sale.id)
    .eq("hospital_id", ctx.hospitalId);

  const saleItems = items ?? [];
  if (saleItems.length === 0) {
    await admin
      .from("pharmacy_sales")
      .update({ status: previousStatus })
      .eq("id", sale.id)
      .eq("hospital_id", ctx.hospitalId)
      .eq("status", "handed_over");
    return { ok: false, error: "Sale has no items to hand over." };
  }

  const stockResult = await deductStockLinesFefo({
    hospitalId: ctx.hospitalId,
    actorUserId: ctx.userId,
    movementType: "sale",
    lines: saleItems.map((item) => ({
      itemId: item.item_id,
      quantity: item.quantity,
      label: "medicine",
      note: `Walk-in sale ${sale.id}`,
    })),
  });
  if (!stockResult.ok) {
    await admin
      .from("pharmacy_sales")
      .update({ status: previousStatus })
      .eq("id", sale.id)
      .eq("hospital_id", ctx.hospitalId)
      .eq("status", "handed_over");
    return stockResult;
  }

  return { ok: true };
}
