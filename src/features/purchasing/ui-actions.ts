"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Json } from "@/types/database";
import type { Supplier } from "@/types/domain";

const supplierUiInputSchema = z
  .object({
    name: z.string().trim().min(2, "Supplier name is required."),
    contactPerson: z.string().trim().optional(),
    email: z.string().trim().email("Enter a valid email.").or(z.literal("")).optional(),
    phone: z.string().trim().optional(),
    address: z.string().trim().optional(),
    paymentTerms: z.string().trim().optional(),
    status: z.enum(["active", "inactive", "blocked"]).optional(),
  })
  .strict();

export type PurchaseOrderUiLine = {
  id: string;
  itemId: string | null;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  receivedQuantity: number;
};

export type PurchaseOrderUi = {
  id: string;
  number: string;
  supplierId: string;
  supplierName: string;
  date: string;
  status: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  notes?: string;
  lines: PurchaseOrderUiLine[];
};

export type PurchaseOrderItemOption = {
  id: string;
  name: string;
  category: string;
  unit: string;
};

const purchaseOrderUiLineSchema = z.object({
  itemId: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Enter a line description.").max(500, "Use 500 characters or fewer."),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
  unitPriceMinor: z.coerce.number().int().min(0, "Unit price cannot be negative."),
});

const purchaseOrderUiInputSchema = z.object({
  supplierId: z.string().uuid("Select a valid supplier."),
  notes: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => (typeof value === "string" ? value.trim() : ""))
    .optional(),
  lines: z.array(purchaseOrderUiLineSchema).min(1, "Add at least one line."),
});

export async function listSuppliersForUi() {
  try {
    const context = await requirePermission("inventory:supplier:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("suppliers")
      .select(
        "id, name, contact_name, contact_email, contact_phone, address, payment_terms, is_active",
      )
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null)
      .order("name", { ascending: true })
      .limit(100);

    if (error) {
      return { ok: false as const, error: "Could not load suppliers. Try again." };
    }

    const suppliers: Supplier[] = (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      contactPerson: row.contact_name ?? "—",
      email: row.contact_email ?? "",
      phone: row.contact_phone ?? "—",
      address: row.address ?? "",
      paymentTerms: row.payment_terms ?? "Net 30",
      accountBalance: 0,
      rating: 0,
      status: row.is_active ? "active" : "inactive",
      categories: [],
    }));

    return { ok: true as const, suppliers };
  } catch {
    return { ok: false as const, error: "You do not have permission to view suppliers." };
  }
}

export async function listPurchaseOrderItemsForUi() {
  try {
    const context = await requirePermission("inventory:item:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("items")
      .select("id, name, category, unit")
      .eq("hospital_id", context.hospitalId)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name", { ascending: true })
      .limit(500);

    if (error) {
      return { ok: false as const, error: "Could not load items. Try again." };
    }

    const items: PurchaseOrderItemOption[] = (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category ?? "",
      unit: row.unit,
    }));

    return { ok: true as const, items };
  } catch {
    return { ok: false as const, error: "You do not have permission to view items." };
  }
}

export async function listPurchaseOrdersForUi() {
  try {
    const context = await requirePermission("inventory:item:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("purchase_orders")
      .select(
        "id, po_no, supplier_id, status, subtotal_minor, tax_minor, total_minor, notes, created_at, suppliers(name), po_lines(id, item_id, description, quantity, unit_price_minor, received_quantity)",
      )
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      return { ok: false as const, error: "Could not load purchase orders. Try again." };
    }

    const orders: PurchaseOrderUi[] = (data ?? []).map((row) => {
      const sup = row.suppliers as unknown as { name?: string } | null;
      const rawLines =
        (
          row as unknown as {
            po_lines?: Array<{
              id: string;
              item_id: string | null;
              description: string;
              quantity: number;
              unit_price_minor: number;
              received_quantity: number;
            }>;
          }
        ).po_lines ?? [];
      return {
        id: row.id,
        number: row.po_no,
        supplierId: row.supplier_id,
        supplierName: sup?.name ?? "Unknown Supplier",
        date: row.created_at.slice(0, 10),
        status: row.status,
        subtotal: row.subtotal_minor / 100,
        taxTotal: row.tax_minor / 100,
        total: row.total_minor / 100,
        notes: row.notes ?? undefined,
        lines: rawLines.map((line) => ({
          id: line.id,
          itemId: line.item_id,
          description: line.description,
          quantity: line.quantity,
          unitPriceMinor: line.unit_price_minor,
          receivedQuantity: line.received_quantity,
        })),
      };
    });

    return { ok: true as const, orders };
  } catch {
    return { ok: false as const, error: "You do not have permission to view purchase orders." };
  }
}

export async function createSupplierForUi(input: {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  paymentTerms?: string;
}) {
  try {
    const context = await requirePermission("inventory:supplier:manage");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const parsed = supplierUiInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid supplier data." };
    }

    const code = `SUP-${Date.now().toString(36).toUpperCase()}`;
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("suppliers")
      .insert({
        hospital_id: context.hospitalId,
        supplier_code: code,
        name: parsed.data.name,
        contact_name: parsed.data.contactPerson || null,
        contact_email: parsed.data.email || null,
        contact_phone: parsed.data.phone || null,
        address: parsed.data.address || null,
        payment_terms: parsed.data.paymentTerms || "Net 30",
        is_active: true,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false as const, error: "Could not create supplier. Try again." };
    }

    return { ok: true as const, id: data.id };
  } catch {
    return { ok: false as const, error: "You do not have permission to create suppliers." };
  }
}

export async function updateSupplierForUi(
  id: string,
  input: {
    name: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    paymentTerms?: string;
    status?: "active" | "inactive" | "blocked";
  },
) {
  try {
    const context = await requirePermission("inventory:supplier:manage");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) {
      return { ok: false as const, error: "Invalid supplier ID." };
    }

    const parsed = supplierUiInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid supplier data." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("suppliers")
      .update({
        name: parsed.data.name,
        contact_name: parsed.data.contactPerson || null,
        contact_email: parsed.data.email || null,
        contact_phone: parsed.data.phone || null,
        address: parsed.data.address || null,
        payment_terms: parsed.data.paymentTerms || "Net 30",
        is_active: parsed.data.status !== "inactive" && parsed.data.status !== "blocked",
      })
      .eq("id", parsedId.data)
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null);

    if (error) {
      return { ok: false as const, error: "Could not update supplier. Try again." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to update suppliers." };
  }
}

export async function createPurchaseOrderForUi(input: unknown) {
  try {
    const context = await requirePermission("inventory:po:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const parsed = purchaseOrderUiInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the purchase order details." };
    }

    const lines = parsed.data.lines.map((line) => ({
      item_id: line.itemId ?? null,
      description: line.description,
      quantity: line.quantity,
      unit_price_minor: line.unitPriceMinor,
    }));

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_purchase_order", {
      p_supplier_id: parsed.data.supplierId,
      p_lines: lines as unknown as Json,
      p_notes: parsed.data.notes || undefined,
    });

    if (error) {
      return { ok: false as const, error: error.message || "Could not create the purchase order." };
    }

    revalidatePath("/purchases");
    revalidatePath("/purchasing/orders");
    return { ok: true as const, id: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create purchase orders." };
  }
}

export async function approvePurchaseOrderForUi(id: string) {
  try {
    const context = await requirePermission("inventory:po:approve");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) {
      return { ok: false as const, error: "Invalid purchase order ID." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("approve_purchase_order", {
      p_purchase_order_id: parsedId.data,
    });

    if (error) {
      return { ok: false as const, error: "Could not approve purchase order." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to approve purchase orders." };
  }
}

export async function cancelPurchaseOrderForUi(id: string) {
  try {
    const context = await requirePermission("inventory:po:cancel");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) {
      return { ok: false as const, error: "Invalid purchase order ID." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("cancel_purchase_order", {
      p_purchase_order_id: parsedId.data,
      p_reason: "Cancelled from purchasing workspace",
    });

    if (error) {
      return { ok: false as const, error: "Could not cancel purchase order." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to cancel purchase orders." };
  }
}
