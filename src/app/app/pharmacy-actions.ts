"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/server/auth/require-permission";
import {
  adjustPrescriptionToAvailableStock,
  createWalkInPharmacySale,
  dispensePrescription,
  handOverWalkInSale,
} from "@/server/hospital/pharmacy";
import { createSupabaseServerClient } from "@/server/supabase/server";

export async function dispensePrescriptionAction(prescriptionId: string) {
  const res = await dispensePrescription(prescriptionId);
  if (res.ok) {
    revalidatePath("/app/pharmacy");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function adjustPrescriptionStockAction(prescriptionId: string) {
  const res = await adjustPrescriptionToAvailableStock(prescriptionId);
  if (res.ok) {
    revalidatePath("/app/pharmacy");
    revalidatePath("/app/cashier");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function createWalkInSaleAction(input: {
  name: string;
  phone: string;
  items: Array<{ itemId: string; quantity: number }>;
}) {
  const schema = z.object({
    name: z.string().trim().min(2, "Enter customer name."),
    phone: z.string().trim().default(""),
    items: z
      .array(z.object({ itemId: z.string().uuid(), quantity: z.number().int().positive() }))
      .min(1, "Add at least one medicine."),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid sale." };
  }

  const res = await createWalkInPharmacySale(parsed.data);
  if (res.ok) {
    revalidatePath("/app/pharmacy");
    revalidatePath("/app/cashier");
  }
  return res;
}

export async function handOverWalkInSaleAction(saleId: string) {
  const res = await handOverWalkInSale(saleId);
  if (res.ok) {
    revalidatePath("/app/pharmacy");
  }
  return res;
}

export async function addMedicineAction(formData: FormData) {
  const ctx = await requirePermission("medicines:manage");
  if (!ctx.hospitalId) return { ok: false as const, error: "Hospital context missing." };

  const schema = z.object({
    brandName: z.string().trim().min(2),
    genericName: z.string().trim().default(""),
    form: z.string().trim().default(""),
    strength: z.string().trim().default(""),
    salePriceMinor: z.coerce.number().int().min(0),
    lowStockLevel: z.coerce.number().int().min(0).default(10),
  });
  const parsed = schema.safeParse({
    brandName: formData.get("brandName"),
    genericName: formData.get("genericName") ?? "",
    form: formData.get("form") ?? "",
    strength: formData.get("strength") ?? "",
    salePriceMinor: formData.get("salePriceMinor"),
    lowStockLevel: formData.get("lowStockLevel") || 10,
  });
  if (!parsed.success) return { ok: false as const, error: "Invalid medicine details." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("items").insert({
    hospital_id: ctx.hospitalId,
    brand_name: parsed.data.brandName,
    generic_name: parsed.data.genericName,
    form: parsed.data.form,
    strength: parsed.data.strength,
    sale_price_minor: parsed.data.salePriceMinor,
    low_stock_level: parsed.data.lowStockLevel,
    created_by: ctx.userId,
  });

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/app/pharmacy");
  return { ok: true as const };
}

export async function receiveStockAction(formData: FormData) {
  const ctx = await requirePermission("stock:receive");
  if (!ctx.hospitalId) return { ok: false as const, error: "Hospital context missing." };

  const schema = z.object({
    itemId: z.string().uuid(),
    quantity: z.coerce.number().int().positive(),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    purchasePriceMinor: z.coerce.number().int().min(0).default(0),
    supplierName: z.string().trim().default(""),
  });
  const parsed = schema.safeParse({
    itemId: formData.get("itemId"),
    quantity: formData.get("quantity"),
    expiryDate: formData.get("expiryDate"),
    purchasePriceMinor: formData.get("purchasePriceMinor") || 0,
    supplierName: formData.get("supplierName") ?? "",
  });
  if (!parsed.success) return { ok: false as const, error: "Invalid stock batch." };

  const supabase = await createSupabaseServerClient();
  const { data: batch, error } = await supabase
    .from("item_batches")
    .insert({
      hospital_id: ctx.hospitalId,
      item_id: parsed.data.itemId,
      quantity: parsed.data.quantity,
      expiry_date: parsed.data.expiryDate,
      purchase_price_minor: parsed.data.purchasePriceMinor,
      supplier_name: parsed.data.supplierName,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !batch) return { ok: false as const, error: error?.message ?? "Failed." };

  const { error: movementErr } = await supabase.from("stock_movements").insert({
    hospital_id: ctx.hospitalId,
    item_id: parsed.data.itemId,
    batch_id: batch.id,
    quantity_change: parsed.data.quantity,
    movement_type: "receive",
    note: parsed.data.supplierName ? `Supplier: ${parsed.data.supplierName}` : "Stock received",
    created_by: ctx.userId,
  });

  if (movementErr) {
    await supabase
      .from("item_batches")
      .delete()
      .eq("id", batch.id)
      .eq("hospital_id", ctx.hospitalId);
    return { ok: false as const, error: movementErr.message };
  }

  revalidatePath("/app/pharmacy");
  return { ok: true as const };
}
