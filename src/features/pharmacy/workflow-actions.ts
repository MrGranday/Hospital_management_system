"use server";

import { revalidatePath } from "next/cache";

import {
  pharmacyDispenseSchema,
  pharmacyItemCreateSchema,
  pharmacyPrepareSchema,
  pharmacySaleSchema,
  pharmacyStockReceiveSchema,
  pharmacyWalkInCustomerSearchSchema,
} from "@/features/pharmacy/schema";
import type {
  PharmacyItem,
  PharmacyPatient,
  PharmacyPaymentStatus,
  PharmacyPrescription,
  PharmacyPrescriptionItem,
  PharmacySale,
  PharmacySnapshotResult,
  PharmacySupplier,
} from "@/features/pharmacy/pharmacy-types";
import type { Json } from "@/types/database";
import { hasPermission, requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to perform this action.";

function revalidatePharmacy() {
  revalidatePath("/app/pharmacy");
}

function asNullable(value: string | null | undefined): string | null {
  return value ? value : null;
}

export async function getPharmacySnapshotAction(): Promise<PharmacySnapshotResult> {
  try {
    const context = await requirePermission("pharmacy:prescription:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const canReadSuppliers = hasPermission(context, "inventory:supplier:read");

    const [
      inventoryResult,
      prescriptionsResult,
      prescriptionItemsResult,
      salesResult,
      suppliersResult,
      currencyResult,
    ] = await Promise.all([
      supabase.rpc("list_pharmacy_inventory", { p_limit: 300 }),
      supabase.rpc("list_pharmacy_prescriptions", { p_limit: 200 }),
      supabase.rpc("list_pharmacy_prescription_items", { p_limit: 1000 }),
      supabase.rpc("list_pharmacy_sales", { p_limit: 100 }),
      canReadSuppliers
        ? supabase.rpc("list_pharmacy_suppliers", { p_limit: 100 })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("hospitals")
        .select("currency")
        .eq("id", context.hospitalId)
        .maybeSingle(),
    ]);

    if (inventoryResult.error || prescriptionsResult.error || prescriptionItemsResult.error) {
      return { ok: false, error: "Could not load pharmacy data. Try again." };
    }
    if (salesResult.error) return { ok: false, error: "Could not load pharmacy sales." };
    if (canReadSuppliers && suppliersResult.error) {
      return { ok: false, error: "Could not load suppliers. Try again." };
    }

    const soon = new Date();
    soon.setDate(soon.getDate() + 90);

    const items: PharmacyItem[] = (inventoryResult.data ?? []).map((row) => {
      const nearestExpiry = asNullable(row.nearest_expiry);
      return {
        id: row.id,
        medicineId: asNullable(row.medicine_id),
        sku: row.sku,
        name: row.name,
        genericName: asNullable(row.generic_name) ?? "",
        strength: asNullable(row.strength) ?? "",
        dosageForm: asNullable(row.dosage_form) ?? "",
        category: asNullable(row.category) ?? "",
        unit: row.unit,
        isActive: row.is_active,
        requiresPrescription: row.requires_prescription,
        isControlled: row.is_controlled,
        reorderLevel: row.reorder_level,
        stock: row.stock,
        nearestExpiry,
        expiringSoon: nearestExpiry !== null && new Date(nearestExpiry) <= soon,
        salePriceMinor: row.sale_price_minor,
        costPriceMinor: row.cost_price_minor,
        currency: row.currency,
      };
    });

    const itemsByPrescription = new Map<string, PharmacyPrescriptionItem[]>();
    for (const row of prescriptionItemsResult.data ?? []) {
      const item: PharmacyPrescriptionItem = {
        id: row.id,
        prescriptionId: row.prescription_id,
        medicationName: row.medication_name,
        dosage: row.dosage,
        frequency: row.frequency,
        duration: asNullable(row.duration) ?? "",
        quantity: row.quantity,
        dispensedQuantity: row.dispensed_quantity,
        instructions: asNullable(row.instructions) ?? "",
        itemId: asNullable(row.item_id),
        medicineId: asNullable(row.medicine_id),
        unitPriceMinor: row.unit_price_minor,
        prepared: row.prepared,
        paymentStatus: row.payment_status as PharmacyPaymentStatus,
      };
      const existing = itemsByPrescription.get(item.prescriptionId) ?? [];
      existing.push(item);
      itemsByPrescription.set(item.prescriptionId, existing);
    }

    const prescriptions: PharmacyPrescription[] = (prescriptionsResult.data ?? []).map((row) => ({
      id: row.id,
      patientId: row.patient_id,
      patientName: row.patient_name,
      patientMrn: row.patient_mrn,
      providerName: row.provider_name,
      status: row.status,
      prescribedAt: row.prescribed_at,
      paymentStatus: row.payment_status as PharmacyPaymentStatus,
      prepared: row.prepared,
      substitutionAllowed: row.substitution_allowed,
      items: itemsByPrescription.get(row.id) ?? [],
    }));

    const sales: PharmacySale[] = (salesResult.data ?? []).map((row) => ({
      id: row.id,
      receiptNo: row.receipt_no,
      customerName: row.customer_name,
      patientId: asNullable(row.patient_id),
      walkInCustomerId: asNullable(row.walk_in_customer_id),
      customerPhone: asNullable(row.customer_phone),
      paymentMethod: asNullable(row.payment_method),
      totalMinor: row.total_minor,
      currency: row.currency,
      itemCount: row.item_count,
      invoiceId: asNullable(row.invoice_id),
      invoiceNo: asNullable(row.invoice_no),
      invoiceStatus: asNullable(row.invoice_status),
      createdAt: row.created_at,
    }));

    const suppliers: PharmacySupplier[] = (suppliersResult.data ?? []).map((row) => ({
      id: row.id,
      code: row.supplier_code,
      name: row.name,
      contactName: asNullable(row.contact_name) ?? "",
      contactEmail: asNullable(row.contact_email) ?? "",
      contactPhone: asNullable(row.contact_phone) ?? "",
      isActive: row.is_active,
    }));

    const currency = currencyResult.data?.currency ?? items[0]?.currency ?? "AFN";
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todaySales = sales.filter(
      (sale) => new Date(sale.createdAt).getTime() >= startOfToday.getTime(),
    );
    return {
      ok: true,
      items,
      prescriptions,
      sales,
      suppliers,
      currency,
      stats: {
        totalUnits: items.reduce((sum, item) => sum + item.stock, 0),
        inventoryValueMinor: items.reduce(
          (sum, item) => sum + item.stock * item.costPriceMinor,
          0,
        ),
        lowStock: items.filter((item) => item.stock <= item.reorderLevel).length,
        expiringSoon: items.filter((item) => item.expiringSoon).length,
        pendingPrescriptions: prescriptions.filter((rx) => rx.status === "active").length,
        salesTodayMinor: todaySales.reduce((sum, sale) => sum + sale.totalMinor, 0),
        transactionsToday: todaySales.length,
      },
      canCreateItem: hasPermission(context, "pharmacy:catalog:manage"),
      canReceiveStock: hasPermission(context, "pharmacy:stock:adjust"),
      canDispense: hasPermission(context, "pharmacy:dispense:create"),
      canSell: hasPermission(context, "pharmacy:sale:create"),
      canReadSuppliers,
      canReleaseUnpaid: hasPermission(context, "finance:waiver:apply"),
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function listPharmacyPatientsAction(): Promise<
  { ok: true; patients: PharmacyPatient[] } | { ok: false; error: string }
> {
  try {
    const context = await requirePermission("reception:patient:read");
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

export async function createPharmacyItemAction(input: unknown): Promise<ActionResult> {
  try {
    await requirePermission("pharmacy:catalog:manage");

    const parsed = pharmacyItemCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the item details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_pharmacy_item", {
      p_sku: parsed.data.sku,
      p_name: parsed.data.name,
      p_generic_name: parsed.data.genericName ?? "",
      p_strength: parsed.data.strength ?? "",
      p_dosage_form: parsed.data.dosageForm ?? "",
      p_category: parsed.data.category ?? "",
      p_unit: parsed.data.unit,
      p_reorder_level: parsed.data.reorderLevel,
      p_requires_prescription: parsed.data.requiresPrescription,
      p_is_controlled: parsed.data.isControlled,
    });

    if (error) return { ok: false, error: error.message || "Could not create the item." };

    revalidatePharmacy();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function receivePharmacyStockAction(input: unknown): Promise<ActionResult> {
  try {
    await requirePermission("pharmacy:stock:adjust");

    const parsed = pharmacyStockReceiveSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the batch details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("receive_pharmacy_stock", {
      p_item_id: parsed.data.itemId,
      p_batch_no: parsed.data.batchNo,
      p_expiry_date: parsed.data.expiryDate,
      p_quantity: parsed.data.quantity,
      p_cost_price_minor: parsed.data.costPriceMinor,
      p_sale_price_minor: parsed.data.salePriceMinor,
      p_currency: parsed.data.currency,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not receive stock." };

    revalidatePharmacy();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function preparePrescriptionAction(input: unknown): Promise<ActionResult> {
  try {
    await requirePermission("pharmacy:dispense:create");

    const parsed = pharmacyPrepareSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Select a prescription." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("prepare_prescription", {
      p_prescription_id: parsed.data.prescriptionId,
    });

    if (error) return { ok: false, error: error.message || "Could not prepare the bill." };

    revalidatePharmacy();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function dispensePrescriptionItemAction(input: unknown): Promise<ActionResult> {
  try {
    await requirePermission("pharmacy:dispense:create");

    const parsed = pharmacyDispenseSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the dispense details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("dispense_prescription_item", {
      p_prescription_item_id: parsed.data.prescriptionItemId,
      p_quantity: parsed.data.quantity,
      p_item_id: parsed.data.itemId ?? undefined,
      p_substitution_reason: parsed.data.substitutionReason ?? undefined,
      p_release_unpaid: parsed.data.releaseUnpaid ?? false,
      p_release_reason: parsed.data.releaseReason ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not dispense the item." };

    revalidatePharmacy();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createPharmacySaleAction(input: unknown): Promise<ActionResult> {
  try {
    await requirePermission("pharmacy:sale:create");

    const parsed = pharmacySaleSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the sale details." };
    }

    const lines = parsed.data.items.map((line) => ({
      item_id: line.itemId,
      quantity: line.quantity,
    }));

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_pharmacy_sale", {
      p_items: lines as unknown as Json,
      p_patient_id: parsed.data.patientId ?? undefined,
      p_walk_in_customer_id: parsed.data.walkInCustomerId ?? undefined,
      p_customer_name: parsed.data.customerName ?? undefined,
      p_customer_phone: parsed.data.customerPhone ?? undefined,
      p_payment_method: parsed.data.patientId ? parsed.data.paymentMethod : undefined,
      p_discount_minor: parsed.data.discountMinor,
      p_notes: parsed.data.notes ?? undefined,
    });

    if (error) return { ok: false, error: error.message || "Could not complete the sale." };

    revalidatePharmacy();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function searchPharmacyCustomersAction(input?: { query?: string }) {
  const parsed = pharmacyWalkInCustomerSearchSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the search text.",
    };
  }

  try {
    await requirePermission("pharmacy:sale:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("search_walk_in_customers", {
      p_query: parsed.data.query ?? undefined,
    });

    if (error) {
      return { ok: false as const, error: "Could not search walk-in customers. Try again." };
    }

    return {
      ok: true as const,
      customers: (data ?? []).map((row) => ({
        id: row.id,
        name: row.full_name,
        phone: asNullable(row.phone),
      })),
    };
  } catch {
    return { ok: false as const, error: "You do not have permission to search walk-in customers." };
  }
}
