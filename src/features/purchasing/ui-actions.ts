"use server";

import { z } from "zod";

import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";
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
};

export async function listSuppliersForUi() {
  try {
    const context = await requirePermission("purchasing:read");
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

export async function listPurchaseOrdersForUi() {
  try {
    const context = await requirePermission("purchasing:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("purchase_orders")
      .select(
        "id, po_no, supplier_id, status, subtotal_minor, tax_minor, total_minor, notes, created_at, suppliers(name)",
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
    const context = await requirePermission("purchasing:create");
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
    const context = await requirePermission("purchasing:update");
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

export async function approvePurchaseOrderForUi(id: string) {
  try {
    const context = await requirePermission("purchasing:approve");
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
    const context = await requirePermission("purchasing:update");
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
