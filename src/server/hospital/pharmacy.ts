import "server-only";

import { requirePermission } from "@/server/auth/require-permission";
import { createBillForModule } from "@/server/hospital/billing-service";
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
  const today = new Date().toISOString().slice(0, 10);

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

async function deductStockFefo(input: {
  hospitalId: string;
  actorUserId: string;
  itemId: string;
  quantity: number;
  movementType: "dispense" | "sale";
  note: string;
}): Promise<{ ok: true; batchId: string } | { ok: false; error: string }> {
  const admin = createSupabaseAdminClient();
  const today = new Date().toISOString().slice(0, 10);

  const { data: batches } = await admin
    .from("item_batches")
    .select("id, quantity, expiry_date")
    .eq("hospital_id", input.hospitalId)
    .eq("item_id", input.itemId)
    .gt("quantity", 0)
    .gte("expiry_date", today)
    .order("expiry_date", { ascending: true });

  const totalValid = (batches ?? []).reduce((s, b) => s + b.quantity, 0);
  if (totalValid < input.quantity) {
    return {
      ok: false,
      error: `Insufficient non-expired stock (available: ${totalValid}, needed: ${input.quantity}). Expired batches are blocked.`,
    };
  }

  let remaining = input.quantity;
  const firstBatchId = batches![0]!.id;

  for (const batch of batches ?? []) {
    if (remaining <= 0) break;
    const take = Math.min(batch.quantity, remaining);
    await admin
      .from("item_batches")
      .update({ quantity: batch.quantity - take })
      .eq("id", batch.id)
      .eq("hospital_id", input.hospitalId);

    await admin.from("stock_movements").insert({
      hospital_id: input.hospitalId,
      item_id: input.itemId,
      batch_id: batch.id,
      quantity_change: -take,
      movement_type: input.movementType,
      note: input.note,
      created_by: input.actorUserId,
    });

    remaining -= take;
  }

  return { ok: true, batchId: firstBatchId };
}

export async function dispensePrescription(
  prescriptionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("pharmacy:dispense");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();
  const { data: rx } = await admin
    .from("prescriptions")
    .select("id, visit_id, invoice_id, status")
    .eq("id", prescriptionId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!rx) return { ok: false, error: "Prescription not found." };
  if (rx.status === "dispensed") return { ok: false, error: "Already dispensed." };

  if (rx.invoice_id) {
    const { data: inv } = await admin
      .from("invoices")
      .select("status")
      .eq("id", rx.invoice_id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();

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

  const { data: items } = await admin
    .from("prescription_items")
    .select("id, medicine_id, medicine_name, quantity, status")
    .eq("prescription_id", rx.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", "pending");

  for (const item of items ?? []) {
    if (item.medicine_id) {
      const res = await deductStockFefo({
        hospitalId: ctx.hospitalId,
        actorUserId: ctx.userId,
        itemId: item.medicine_id,
        quantity: item.quantity,
        movementType: "dispense",
        note: `Rx ${rx.id}`,
      });
      if (!res.ok) return res;

      await admin.from("dispensations").insert({
        hospital_id: ctx.hospitalId,
        prescription_id: rx.id,
        prescription_item_id: item.id,
        batch_id: res.batchId,
        quantity: item.quantity,
        created_by: ctx.userId,
      });
    }

    await admin
      .from("prescription_items")
      .update({ status: "dispensed" })
      .eq("id", item.id)
      .eq("hospital_id", ctx.hospitalId);
  }

  await admin
    .from("prescriptions")
    .update({ status: "dispensed" })
    .eq("id", rx.id)
    .eq("hospital_id", ctx.hospitalId);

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

  const admin = createSupabaseAdminClient();
  const { data: catalog } = await admin
    .from("items")
    .select("id, brand_name, sale_price_minor")
    .eq("hospital_id", ctx.hospitalId)
    .in(
      "id",
      input.items.map((i) => i.itemId),
    );

  const map = new Map((catalog ?? []).map((c) => [c.id, c]));
  const billLines = input.items
    .filter((i) => map.has(i.itemId))
    .map((i) => {
      const m = map.get(i.itemId)!;
      return {
        description: m.brand_name,
        quantity: i.quantity,
        unitPriceMinor: m.sale_price_minor,
      };
    });

  const bill = await createBillForModule({
    hospitalId: ctx.hospitalId,
    actorUserId: ctx.userId,
    walkInName: input.name,
    category: "pharmacy_walkin",
    lines: billLines,
  });

  const { data: sale, error: saleErr } = await admin
    .from("pharmacy_sales")
    .insert({
      hospital_id: ctx.hospitalId,
      walk_in_name: input.name,
      walk_in_phone: input.phone,
      invoice_id: bill.invoiceId,
      status: bill.totalMinor > 0 ? "waiting_payment" : "paid",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (saleErr || !sale) {
    return { ok: false, error: saleErr?.message ?? "Failed to create walk-in sale." };
  }

  await admin.from("pharmacy_sale_items").insert(
    input.items
      .filter((i) => map.has(i.itemId))
      .map((i) => {
        const m = map.get(i.itemId)!;
        return {
          hospital_id: ctx.hospitalId!,
          sale_id: sale.id,
          item_id: i.itemId,
          quantity: i.quantity,
          unit_price_minor: m.sale_price_minor,
          line_total_minor: i.quantity * m.sale_price_minor,
          created_by: ctx.userId,
        };
      }),
  );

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

  const { data: items } = await admin
    .from("pharmacy_sale_items")
    .select("id, item_id, quantity")
    .eq("sale_id", sale.id)
    .eq("hospital_id", ctx.hospitalId);

  for (const item of items ?? []) {
    const res = await deductStockFefo({
      hospitalId: ctx.hospitalId,
      actorUserId: ctx.userId,
      itemId: item.item_id,
      quantity: item.quantity,
      movementType: "sale",
      note: `Walk-in sale ${sale.id}`,
    });
    if (!res.ok) return res;
  }

  await admin
    .from("pharmacy_sales")
    .update({ status: "handed_over" })
    .eq("id", sale.id)
    .eq("hospital_id", ctx.hospitalId);

  return { ok: true };
}
