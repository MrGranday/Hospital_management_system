"use server";

import { z } from "zod";

import type {
  CashierInvoiceDetailUi,
  CashierInvoiceUi,
  ChargeUi,
  InvoiceLineUi,
  InvoiceStatus,
  InvoiceUi,
  ServicePriceHistoryUi,
  ServiceUi,
  WalkInCustomerUi,
} from "@/features/billing/billing-types";
import {
  hasPermission,
  requirePermission,
} from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { getCurrency, getTaxRate } from "@/server/hospital-settings";

const OVERDUE_DAYS = 30;

function deriveStatus(
  dbStatus: string,
  totalMinor: number,
  paidMinor: number,
  creditMinor: number,
  issuedAt: string | null,
): InvoiceStatus {
  if (dbStatus === "voided") return "voided";
  if (dbStatus === "draft") return "draft";
  if (dbStatus === "credited") return "credited";

  const balance = totalMinor - paidMinor - creditMinor;
  if (balance <= 0) return "paid";
  if (paidMinor > 0) return "partial";

  if (issuedAt) {
    const days = (Date.now() - new Date(issuedAt).getTime()) / 86_400_000;
    if (days > OVERDUE_DAYS) return "overdue";
  }

  return "unpaid";
}

function rpcError(message: string): string {
  if (message.includes("amount_exceeds_balance")) {
    return "The payment is more than the outstanding balance.";
  }
  if (message.includes("invoice_paid")) {
    return "This invoice is already paid.";
  }
  if (message.includes("invoice_closed")) {
    return "This invoice is closed and cannot take payments.";
  }
  if (message.includes("invalid_amount")) {
    return "Enter a valid payment amount.";
  }
  if (message.includes("invalid_payment_method")) {
    return "Select a valid payment method.";
  }
  if (message.includes("invalid_patient")) {
    return "Select a valid patient.";
  }
  if (message.includes("invalid_currency")) {
    return "Use a valid 3-letter currency code.";
  }
  if (message.includes("invalid_lines")) {
    return "Add at least one valid line item.";
  }
  if (message.includes("not_authorized")) {
    return "You do not have permission to change billing records.";
  }
  if (message.includes("invalid_discount")) {
    return "Enter a discount within the invoice total.";
  }
  if (message.includes("discount_requires_approval")) {
    return "This discount needs supervisor approval.";
  }
  if (message.includes("reason_required")) {
    return "Enter a reason for the discount.";
  }
  if (message.includes("invoice_paid")) {
    return "This invoice is already paid.";
  }
  if (message.includes("invoice_closed")) {
    return "This invoice is closed and cannot be changed.";
  }
  if (message.includes("invalid_invoice")) {
    return "Select a valid invoice.";
  }
  if (message.includes("invalid_customer")) {
    return "Select a valid walk-in customer.";
  }
  if (message.includes("invalid_name")) {
    return "Enter the customer name.";
  }
  if (message.includes("invalid_phone")) {
    return "Enter the customer phone number.";
  }
  if (message.includes("invalid_service")) {
    return "Select an active service.";
  }
  if (message.includes("invalid_line_description")) {
    return "Enter a description for every line.";
  }
  if (message.includes("invalid_line_quantity")) {
    return "Quantity must be at least 1.";
  }
  if (message.includes("invalid_line_price")) {
    return "Unit price cannot be negative.";
  }
  if (message.includes("invalid_status")) {
    return "Select a valid invoice status.";
  }
  if (message.includes("invalid_totals")) {
    return "Check the tax and discount amounts.";
  }
  if (message.includes("invalid_payments")) {
    return "Add at least one valid payment.";
  }
  if (message.includes("invalid_payment_method")) {
    return "Select cash, card or transfer.";
  }
  if (message.includes("no_pending_charges")) {
    return "There are no unbilled charges for this patient.";
  }
  if (message.includes("invoice_exists")) {
    return "An invoice already exists for these charges.";
  }
  if (message.includes("duplicate key") || message.includes("services_code_hospital_key")) {
    return "A service with this code already exists.";
  }
  return "The billing request could not be completed. Try again.";
}

export async function listInvoicesForUi() {
  try {
    const context = await requirePermission("finance:invoice:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const hospitalId = context.hospitalId;
    const supabase = await createSupabaseServerClient();
    const { data: rows, error } = await supabase.rpc("list_invoices", { p_limit: 200 });

    if (error) {
      return { ok: false as const, error: "Could not load invoices. Try again." };
    }

    const invoiceIds = (rows ?? []).map((row) => row.id);
    const linesByInvoice = new Map<string, InvoiceLineUi[]>();

    if (invoiceIds.length > 0) {
      const { data: lineRows, error: linesError } = await supabase
        .from("invoice_lines")
        .select("id, invoice_id, description, quantity, unit_price_minor, line_total_minor")
        .in("invoice_id", invoiceIds)
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("created_at", { ascending: true });

      if (linesError) {
        return { ok: false as const, error: "Could not load invoice lines. Try again." };
      }

      for (const line of lineRows ?? []) {
        const list = linesByInvoice.get(line.invoice_id) ?? [];
        list.push({
          id: line.id,
          description: line.description,
          quantity: line.quantity,
          unitPriceMinor: line.unit_price_minor,
          lineTotalMinor: line.line_total_minor,
        });
        linesByInvoice.set(line.invoice_id, list);
      }
    }

    const invoices: InvoiceUi[] = (rows ?? []).map((row) => {
      const paidMinor = Number(row.paid_minor);
      const creditMinor = Number(row.credit_minor);
      return {
        id: row.id,
        number: row.invoice_no,
        patientId: row.patient_id,
        patientName: row.patient_name,
        mrn: row.patient_mrn,
        status: deriveStatus(
          row.status,
          row.total_minor,
          paidMinor,
          creditMinor,
          row.issued_at,
        ),
        issuedAt: row.issued_at,
        createdAt: row.created_at,
        subtotalMinor: row.subtotal_minor,
        taxMinor: row.tax_minor,
        totalMinor: row.total_minor,
        paidMinor,
        creditMinor,
        balanceMinor: Math.max(0, row.total_minor - paidMinor - creditMinor),
        currency: row.currency.trim(),
        version: row.version,
        items: linesByInvoice.get(row.id) ?? [],
      };
    });

    return {
      ok: true as const,
      invoices,
      canCreate: hasPermission(context, "finance:invoice:create"),
      canUpdate: hasPermission(context, "finance:invoice:issue"),
      canPrint: hasPermission(context, "finance:invoice:print"),
    };
  } catch {
    return { ok: false as const, error: "You do not have permission to view invoices." };
  }
}

const createInputSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  currency: z.string().trim().length(3, "Use a 3-letter currency code.").optional(),
  taxMinor: z.number().int().min(0, "Tax cannot be negative.").optional(),
  status: z.enum(["draft", "issued"]).default("issued"),
  lines: z
    .array(
      z.object({
        description: z.string().trim().min(1, "Enter a line description.").max(300, "Use 300 characters or fewer."),
        quantity: z.number().int().min(1, "Quantity must be at least 1.").max(10_000, "Quantity is too large."),
        unitPriceMinor: z.number().int().min(0, "Unit price cannot be negative."),
      }),
    )
    .min(1, "Add at least one line item.")
    .max(100, "Add 100 line items or fewer."),
});

export async function createInvoiceForUi(input: {
  patientId: string;
  currency?: string;
  taxMinor?: number;
  status?: "draft" | "issued";
  lines: { description: string; quantity: number; unitPriceMinor: number }[];
}) {
  const parsed = createInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the invoice details.",
    };
  }

  try {
    const context = await requirePermission("finance:invoice:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    // Use hospital settings for defaults if not provided
    const [currency, taxRate] = await Promise.all([
      parsed.data.currency ?? getCurrency(),
      parsed.data.taxMinor ?? getTaxRate(),
    ]);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_invoice_v2", {
      p_patient_id: parsed.data.patientId,
      p_currency: currency,
      p_tax_minor: taxRate,
      p_status: parsed.data.status,
      p_lines: parsed.data.lines.map((line) => ({
        description: line.description,
        quantity: line.quantity,
        unit_price_minor: line.unitPriceMinor,
      })),
      p_discount_minor: 0,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not create the invoice. Try again." };
    }

    return { ok: true as const, invoiceId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create invoices." };
  }
}

const paymentInputSchema = z.object({
  invoiceId: z.string().uuid("Unknown invoice."),
  amountMinor: z.number().int().min(1, "Enter an amount greater than 0."),
  paymentMethod: z.enum(["cash", "card", "insurance", "transfer"]),
  reference: z.string().trim().max(200, "Use 200 characters or fewer.").optional().default(""),
});

export async function recordPaymentForUi(input: {
  invoiceId: string;
  amountMinor: number;
  paymentMethod: "cash" | "card" | "insurance" | "transfer";
  reference?: string;
}) {
  const parsed = paymentInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the payment details.",
    };
  }

  try {
    const context = await requirePermission("finance:payment:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("record_invoice_payment", {
      p_invoice_id: parsed.data.invoiceId,
      p_amount_minor: parsed.data.amountMinor,
      p_payment_method: parsed.data.paymentMethod,
      p_reference: parsed.data.reference || undefined,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not record the payment. Try again." };
    }

    return { ok: true as const, paymentId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to record payments." };
  }
}

const voidInputSchema = z.object({
  invoiceId: z.string().uuid("Unknown invoice."),
  reason: z.string().trim().max(500, "Use 500 characters or fewer.").optional().default(""),
});

export async function voidInvoiceForUi(input: { invoiceId: string; reason?: string }) {
  const parsed = voidInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Unknown invoice.",
    };
  }

  try {
    const context = await requirePermission("finance:invoice:void");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("void_invoice", {
      p_invoice_id: parsed.data.invoiceId,
      p_reason: parsed.data.reason,
    });

    if (error) {
      return { ok: false as const, error: rpcError(error.message) };
    }
    if (!data) {
      return { ok: false as const, error: "This invoice cannot be voided." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to void invoices." };
  }
}

const serviceTextSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    const trimmed = typeof value === "string" ? value.trim() : "";
    return trimmed === "" ? null : trimmed;
  });

const serviceCreateInputSchema = z.object({
  code: z.string().trim().min(1, "Enter a service code.").max(50, "Use 50 characters or fewer."),
  name: z.string().trim().min(1, "Enter a service name.").max(200, "Use 200 characters or fewer."),
  description: serviceTextSchema.refine((value) => value === null || value.length <= 1000, {
    message: "Use 1000 characters or fewer.",
  }),
  department: serviceTextSchema.refine((value) => value === null || value.length <= 100, {
    message: "Use 100 characters or fewer.",
  }),
  category: z
    .enum(["consultation", "lab", "imaging", "procedure", "bed", "medicine", "other"])
    .default("other"),
  unitPriceMinor: z.number().int().min(0, "Price must be zero or greater."),
  currency: z
    .string()
    .trim()
    .length(3, "Use a 3-letter currency code.")
    .transform((value) => value.toUpperCase())
    .default("AFN"),
  isActive: z.boolean().default(true),
  isTaxable: z.boolean().default(false),
});

const serviceUpdateInputSchema = serviceCreateInputSchema.extend({
  id: z.string().uuid("Unknown service."),
  version: z.number().int().min(1, "Unknown service version."),
});

const cashierQuerySchema = z.object({
  query: z.string().trim().max(80, "Search with 80 characters or fewer.").optional().default(""),
  limit: z.number().int().min(1).max(200).optional().default(100),
});

const cashierInvoiceDetailSchema = z.object({
  invoice: z.object({
    id: z.string().uuid(),
    invoice_no: z.string(),
    status: z.string(),
    subtotal_minor: z.number(),
    tax_minor: z.number(),
    discount_minor: z.number().nullable().optional(),
    discount_reason: z.string().nullable().optional(),
    total_minor: z.number(),
    currency: z.string(),
    issued_at: z.string().nullable(),
    created_at: z.string(),
    version: z.number(),
    visit_id: z.string().uuid().nullable(),
  }),
  owner: z.object({
    name: z.string().nullable(),
    mrn: z.string().nullable(),
    phone: z.string().nullable(),
    kind: z.string(),
  }),
  lines: z.array(
    z.object({
      id: z.string().uuid(),
      service_id: z.string().uuid().nullable(),
      description: z.string(),
      quantity: z.number(),
      unit_price_minor: z.number(),
      line_total_minor: z.number(),
      department: z.string().nullable(),
    }),
  ),
  payments: z.array(
    z.object({
      id: z.string().uuid(),
      amount_minor: z.number(),
      payment_method: z.string(),
      reference: z.string().nullable(),
      paid_at: z.string(),
    }),
  ),
  receipts: z.array(
    z.object({
      id: z.string().uuid(),
      receipt_no: z.string(),
      amount_minor: z.number(),
      issued_at: z.string(),
      is_copy: z.boolean(),
    }),
  ),
});

const splitPaymentSchema = z.object({
  invoiceId: z.string().uuid("Unknown invoice."),
  payments: z
    .array(
      z.object({
        method: z.enum(["cash", "card", "transfer"]),
        amountMinor: z.number().int().min(1, "Enter an amount greater than 0."),
        reference: z.string().trim().max(200, "Use 200 characters or fewer.").optional().default(""),
        receivedMinor: z.number().int().min(0).optional().default(0),
        changeMinor: z.number().int().min(0).optional().default(0),
      }),
    )
    .min(1, "Add at least one payment.")
    .max(10, "Add 10 payments or fewer."),
  createReceipt: z.boolean().optional().default(true),
});

const discountSchema = z.object({
  invoiceId: z.string().uuid("Unknown invoice."),
  discountMinor: z.number().int().min(0, "Discount cannot be negative."),
  reason: z.string().trim().min(1, "Enter a reason for the discount.").max(500, "Use 500 characters or fewer."),
});

const walkInCustomerSchema = z.object({
  fullName: z.string().trim().min(1, "Enter the customer name.").max(200, "Use 200 characters or fewer."),
  phone: z.string().trim().min(1, "Enter the customer phone number.").max(40, "Use 40 characters or fewer."),
  notes: z.string().trim().max(1000, "Use 1000 characters or fewer.").optional().default(""),
});

const walkInInvoiceSchema = z.object({
  customerId: z.string().uuid("Select a valid walk-in customer."),
  currency: z.string().trim().length(3, "Use a 3-letter currency code.").optional().default("AFN"),
  taxMinor: z.number().int().min(0, "Tax cannot be negative.").optional().default(0),
  discountMinor: z.number().int().min(0, "Discount cannot be negative.").optional().default(0),
  discountReason: z.string().trim().max(500, "Use 500 characters or fewer.").optional().default(""),
  status: z.enum(["draft", "issued"]).optional().default("issued"),
  lines: z
    .array(
      z.object({
        serviceId: z.string().uuid().optional(),
        description: z.string().trim().max(300, "Use 300 characters or fewer.").optional().default(""),
        quantity: z.number().int().min(1, "Quantity must be at least 1.").max(10_000, "Quantity is too large."),
        unitPriceMinor: z.number().int().min(0, "Unit price cannot be negative.").optional().default(0),
      }),
    )
    .min(1, "Add at least one line.")
    .max(100, "Add 100 lines or fewer."),
});

const chargeInvoiceSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  visitId: z.string().uuid().nullable().optional(),
  chargeIds: z.array(z.string().uuid()).min(1, "Select at least one charge.").max(100, "Select 100 charges or fewer."),
  taxMinor: z.number().int().min(0, "Tax cannot be negative.").optional().default(0),
  discountMinor: z.number().int().min(0, "Discount cannot be negative.").optional().default(0),
  discountReason: z.string().trim().max(500, "Use 500 characters or fewer.").optional().default(""),
  status: z.enum(["draft", "issued"]).optional().default("issued"),
});

export async function listServicesForUi(input?: { query?: string; includeInactive?: boolean }) {
  try {
    const context = await requirePermission("finance:invoice:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: rows, error } = await supabase.rpc("list_services", {
      p_query: input?.query?.trim() || undefined,
      p_include_inactive: input?.includeInactive ?? false,
    });

    if (error) {
      return { ok: false as const, error: "Could not load services. Try again." };
    }

    const services: ServiceUi[] = (rows ?? []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      department: row.department,
      category: row.category,
      unitPriceMinor: row.unit_price_minor,
      currency: row.currency.trim(),
      isActive: row.is_active,
      isTaxable: row.is_taxable,
      version: row.version,
      updatedAt: row.updated_at,
    }));

    return {
      ok: true as const,
      services,
      canCreate: hasPermission(context, "finance:price:manage"),
      canUpdate: hasPermission(context, "finance:price:manage"),
    };
  } catch {
    return { ok: false as const, error: "You do not have permission to view services." };
  }
}

export async function createServiceForUi(input: {
  code: string;
  name: string;
  description?: string;
  department?: string;
  category?: string;
  unitPriceMinor: number;
  currency?: string;
  isActive?: boolean;
  isTaxable?: boolean;
}) {
  const parsed = serviceCreateInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the service details." };
  }

  try {
    const context = await requirePermission("finance:price:manage");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("services")
      .insert({
        hospital_id: context.hospitalId,
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description,
        department: parsed.data.department,
        category: parsed.data.category,
        unit_price_minor: parsed.data.unitPriceMinor,
        currency: parsed.data.currency,
        is_active: parsed.data.isActive,
        is_taxable: parsed.data.isTaxable,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not create the service. Try again." };
    }

    return { ok: true as const, serviceId: data.id };
  } catch {
    return { ok: false as const, error: "You do not have permission to create services." };
  }
}

export async function updateServiceForUi(input: {
  id: string;
  version: number;
  code: string;
  name: string;
  description?: string;
  department?: string;
  category?: string;
  unitPriceMinor: number;
  currency?: string;
  isActive?: boolean;
  isTaxable?: boolean;
}) {
  const parsed = serviceUpdateInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the service details." };
  }

  try {
    const context = await requirePermission("finance:price:manage");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("services")
      .update({
        name: parsed.data.name,
        description: parsed.data.description,
        department: parsed.data.department,
        category: parsed.data.category,
        unit_price_minor: parsed.data.unitPriceMinor,
        currency: parsed.data.currency,
        is_active: parsed.data.isActive,
        is_taxable: parsed.data.isTaxable,
      })
      .eq("id", parsed.data.id)
      .eq("hospital_id", context.hospitalId)
      .eq("version", parsed.data.version)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    if (error) {
      return { ok: false as const, error: rpcError(error.message) };
    }
    if (!data) {
      return { ok: false as const, error: "This service changed. Refresh and try again." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to update services." };
  }
}

export async function listCashierInvoicesForUi(input?: { query?: string; limit?: number }) {
  const parsed = cashierQuerySchema.safeParse(input ?? {});
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the search details." };
  }

  try {
    const context = await requirePermission("finance:invoice:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: rows, error } = await supabase.rpc("list_cashier_invoices", {
      p_query: parsed.data.query || undefined,
      p_limit: parsed.data.limit,
    });

    if (error) {
      return { ok: false as const, error: "Could not load the cashier queue. Try again." };
    }

    const invoices: CashierInvoiceUi[] = (rows ?? []).map((row) => ({
      id: row.id,
      number: row.invoice_no,
      status: row.status,
      ownerName: row.owner_name ?? "Unknown",
      ownerMrn: row.owner_mrn,
      ownerPhone: row.owner_phone,
      visitId: row.visit_id,
      totalMinor: row.total_minor,
      paidMinor: Number(row.paid_minor),
      creditMinor: Number(row.credit_minor),
      balanceMinor: Number(row.balance_minor),
      currency: row.currency.trim(),
      issuedAt: row.issued_at,
      createdAt: row.created_at,
    }));

    return {
      ok: true as const,
      invoices,
      canCollect: hasPermission(context, "finance:payment:create"),
      canDiscount: hasPermission(context, "finance:discount:apply"),
      canPrint: hasPermission(context, "finance:payment:print"),
    };
  } catch {
    return { ok: false as const, error: "Could not load invoice." };
  }
}

export async function getCashierInvoiceForUi(invoiceId: string) {
  const parsedId = z.string().uuid("Unknown invoice.").safeParse(invoiceId);
  if (!parsedId.success) {
    return { ok: false as const, error: parsedId.error.issues[0]?.message ?? "Unknown invoice." };
  }

  try {
    const context = await requirePermission("finance:invoice:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("get_cashier_invoice", { p_invoice_id: parsedId.data });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not load the invoice." };
    }

    const parsed = cashierInvoiceDetailSchema.safeParse(data);
    if (!parsed.success) {
      return { ok: false as const, error: "The invoice details are incomplete." };
    }

    const row = parsed.data;
    const detail: CashierInvoiceDetailUi = {
      invoice: {
        id: row.invoice.id,
        number: row.invoice.invoice_no,
        status: row.invoice.status,
        ownerName: row.owner.name ?? "Unknown",
        ownerMrn: row.owner.mrn,
        ownerPhone: row.owner.phone,
        visitId: row.invoice.visit_id,
        totalMinor: row.invoice.total_minor,
        paidMinor: row.payments.reduce((sum, payment) => sum + payment.amount_minor, 0),
        creditMinor: 0,
        balanceMinor: Math.max(
          0,
          row.invoice.total_minor - row.payments.reduce((sum, payment) => sum + payment.amount_minor, 0),
        ),
        currency: row.invoice.currency.trim(),
        issuedAt: row.invoice.issued_at,
        createdAt: row.invoice.created_at,
        subtotalMinor: row.invoice.subtotal_minor,
        taxMinor: row.invoice.tax_minor,
        discountMinor: row.invoice.discount_minor ?? 0,
        discountReason: row.invoice.discount_reason ?? null,
        version: row.invoice.version,
      },
      lines: row.lines.map((line) => ({
        id: line.id,
        serviceId: line.service_id,
        department: line.department,
        description: line.description,
        quantity: line.quantity,
        unitPriceMinor: line.unit_price_minor,
        lineTotalMinor: line.line_total_minor,
      })),
      payments: row.payments.map((payment) => ({
        id: payment.id,
        amountMinor: payment.amount_minor,
        method: payment.payment_method,
        reference: payment.reference,
        paidAt: payment.paid_at,
      })),
      receipts: row.receipts.map((receipt) => ({
        id: receipt.id,
        receiptNo: receipt.receipt_no,
        amountMinor: receipt.amount_minor,
        issuedAt: receipt.issued_at,
        isCopy: receipt.is_copy,
      })),
    };

    return {
      ok: true as const,
      detail,
      canCollect: hasPermission(context, "finance:payment:create"),
      canDiscount: hasPermission(context, "finance:discount:apply"),
      canPrint: hasPermission(context, "finance:payment:print"),
    };
  } catch {
    return { ok: false as const, error: "Could not load invoice." };
  }
}

export async function applyInvoiceDiscountForUi(input: {
  invoiceId: string;
  discountMinor: number;
  reason: string;
}) {
  const parsed = discountSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the discount details." };
  }

  try {
    await requirePermission("finance:discount:apply");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("apply_invoice_discount", {
      p_invoice_id: parsed.data.invoiceId,
      p_discount_minor: parsed.data.discountMinor,
      p_reason: parsed.data.reason,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not apply the discount." };
    }

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to apply discounts." };
  }
}

export async function recordSplitPaymentForUi(input: {
  invoiceId: string;
  payments: Array<{
    method: "cash" | "card" | "transfer";
    amountMinor: number;
    reference?: string;
    receivedMinor?: number;
    changeMinor?: number;
  }>;
  createReceipt?: boolean;
}) {
  const parsed = splitPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the payment details." };
  }

  try {
    await requirePermission("finance:payment:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("record_split_payment", {
      p_invoice_id: parsed.data.invoiceId,
      p_payments: parsed.data.payments.map((payment) => ({
        method: payment.method,
        amount_minor: payment.amountMinor,
        reference: payment.reference || null,
        received_minor: payment.receivedMinor,
        change_minor: payment.changeMinor,
      })),
      p_create_receipt: parsed.data.createReceipt,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not record the payment." };
    }

    const result = z
      .object({
        invoice_id: z.string().uuid(),
        status: z.string(),
        payment_ids: z.array(z.string().uuid()),
        receipt_id: z.string().uuid().nullable(),
        receipt_no: z.string().nullable(),
      })
      .safeParse(data);

    if (!result.success) {
      return { ok: false as const, error: "The payment was recorded but the receipt is unavailable." };
    }

    return { ok: true as const, ...result.data };
  } catch {
    return { ok: false as const, error: "You do not have permission to collect payments." };
  }
}

export async function createWalkInCustomerForUi(input: {
  fullName: string;
  phone: string;
  notes?: string;
}) {
  const parsed = walkInCustomerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the customer details." };
  }

  try {
    await requirePermission("finance:invoice:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_walk_in_customer", {
      p_full_name: parsed.data.fullName,
      p_phone: parsed.data.phone,
      p_notes: parsed.data.notes || undefined,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not create the customer." };
    }

    return { ok: true as const, customerId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create walk-in customers." };
  }
}

export async function searchWalkInCustomersForUi(query?: string) {
  try {
    const context = await requirePermission("finance:invoice:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: rows, error } = await supabase.rpc("search_walk_in_customers", {
      p_query: query?.trim() || undefined,
    });

    if (error) {
      return { ok: false as const, error: "Could not load walk-in customers." };
    }

    const customers: WalkInCustomerUi[] = (rows ?? []).map((row) => ({
      id: row.id,
      fullName: row.full_name,
      phone: row.phone,
      createdAt: row.created_at,
    }));

    return { ok: true as const, customers };
  } catch {
    return { ok: false as const, error: "You do not have permission to view walk-in customers." };
  }
}

export async function createWalkInInvoiceForUi(input: {
  customerId: string;
  currency?: string;
  taxMinor?: number;
  discountMinor?: number;
  discountReason?: string;
  status?: "draft" | "issued";
  lines: Array<{
    serviceId?: string;
    description?: string;
    quantity: number;
    unitPriceMinor?: number;
  }>;
}) {
  const parsed = walkInInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the invoice details." };
  }

  try {
    await requirePermission("finance:invoice:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_walk_in_invoice", {
      p_customer_id: parsed.data.customerId,
      p_currency: parsed.data.currency,
      p_tax_minor: parsed.data.taxMinor,
      p_status: parsed.data.status,
      p_lines: parsed.data.lines.map((line) => ({
        service_id: line.serviceId ?? null,
        description: line.description || null,
        quantity: line.quantity,
        unit_price_minor: line.unitPriceMinor,
      })),
      p_discount_minor: parsed.data.discountMinor,
      p_discount_reason: parsed.data.discountReason || undefined,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not create the invoice." };
    }

    return { ok: true as const, invoiceId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create invoices." };
  }
}

export async function createInvoiceFromChargesForUi(input: {
  patientId: string;
  visitId?: string | null;
  chargeIds: string[];
  taxMinor?: number;
  discountMinor?: number;
  discountReason?: string;
  status?: "draft" | "issued";
}) {
  const parsed = chargeInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the invoice details." };
  }

  try {
    await requirePermission("finance:invoice:create");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_invoice_from_charges", {
      p_patient_id: parsed.data.patientId,
      p_visit_id: parsed.data.visitId ?? undefined,
      p_charge_ids: parsed.data.chargeIds,
      p_tax_minor: parsed.data.taxMinor,
      p_discount_minor: parsed.data.discountMinor,
      p_discount_reason: parsed.data.discountReason || undefined,
      p_status: parsed.data.status,
    });

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not create the invoice." };
    }

    return { ok: true as const, invoiceId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create invoices." };
  }
}

const chargeCreateSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  visitId: z.string().uuid().nullable().optional(),
  serviceId: z.string().uuid("Select a valid service."),
  quantity: z.number().int().min(1, "Quantity must be at least 1.").max(10_000, "Quantity is too large."),
});

const chargeListSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  visitId: z.string().uuid().nullable().optional(),
});

export async function createChargeForUi(input: {
  patientId: string;
  visitId?: string | null;
  serviceId: string;
  quantity: number;
}) {
  const parsed = chargeCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the charge details." };
  }

  try {
    const context = await requirePermission("finance:invoice:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: service, error: serviceError } = await supabase
      .from("services")
      .select("id, name, unit_price_minor, currency, department, is_active")
      .eq("id", parsed.data.serviceId)
      .eq("hospital_id", context.hospitalId)
      .is("deleted_at", null)
      .maybeSingle();

    if (serviceError || !service || !service.is_active) {
      return { ok: false as const, error: "Select an active service." };
    }

    const sourceRef = `${parsed.data.visitId ? `visit:${parsed.data.visitId}` : `patient:${parsed.data.patientId}`}:${crypto.randomUUID()}`;
    const { data, error } = await supabase
      .from("charges")
      .insert({
        hospital_id: context.hospitalId,
        patient_id: parsed.data.patientId,
        visit_id: parsed.data.visitId ?? null,
        service_id: service.id,
        description: service.name,
        quantity: parsed.data.quantity,
        unit_price_minor: service.unit_price_minor,
        currency: service.currency,
        department: service.department,
        source_module: "manual",
        source_ref: sourceRef,
        status: "pending",
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false as const, error: error ? rpcError(error.message) : "Could not add the charge." };
    }

    return { ok: true as const, chargeId: data.id };
  } catch {
    return { ok: false as const, error: "You do not have permission to add charges." };
  }
}

export async function listPendingChargesForUi(input: { patientId: string; visitId?: string | null }) {
  const parsed = chargeListSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the charge details." };
  }

  try {
    const context = await requirePermission("finance:invoice:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_pending_charges_for_visit", {
      p_patient_id: parsed.data.patientId,
      p_visit_id: parsed.data.visitId ?? undefined,
    });

    if (error) {
      return { ok: false as const, error: "Could not load charges. Try again." };
    }

    const charges: ChargeUi[] = (data ?? []).map((row) => ({
      id: row.id,
      serviceId: row.service_id,
      description: row.description,
      quantity: row.quantity,
      unitPriceMinor: row.unit_price_minor,
      currency: row.currency.trim(),
      status: row.status,
      visitId: row.visit_id,
      createdAt: row.created_at,
    }));

    return { ok: true as const, charges };
  } catch {
    return { ok: false as const, error: "You do not have permission to view charges." };
  }
}

export async function listServicePriceHistoryForUi(input: { serviceId: string }) {
  try {
    const context = await requirePermission("finance:invoice:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("service_price_history")
      .select("id, service_id, old_price_minor, new_price_minor, currency, reason, changed_by, changed_at")
      .eq("hospital_id", context.hospitalId)
      .eq("service_id", input.serviceId)
      .order("changed_at", { ascending: false })
      .limit(50);

    if (error) {
      return { ok: false as const, error: "Could not load price history. Try again." };
    }

    const history: ServicePriceHistoryUi[] = (data ?? []).map((row) => ({
      id: row.id,
      serviceId: row.service_id,
      oldPriceMinor: row.old_price_minor,
      newPriceMinor: row.new_price_minor,
      currency: row.currency.trim(),
      reason: row.reason,
      changedBy: row.changed_by,
      changedAt: row.changed_at,
    }));

    return { ok: true as const, history };
  } catch {
    return { ok: false as const, error: "You do not have permission to view price history." };
  }
}
