"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

const creditNoteCreateSchema = z
  .object({
    invoiceId: z.string().uuid("Select an invoice."),
    amountMinor: z.coerce.number().int().min(1, "Amount must be positive."),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("AFN"),
    reason: z.string().trim().min(3, "Reason is required.").max(300),
  })
  .strict();

const creditNoteDecisionSchema = z
  .object({
    creditNoteId: z.string().uuid(),
    decision: z.enum(["approved", "rejected"]),
  })
  .strict();

const patientDepositCreateSchema = z
  .object({
    patientId: z.string().uuid("Select a patient."),
    amountMinor: z.coerce.number().int().min(1, "Deposit must be positive."),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("AFN"),
    paymentMethod: z.enum(["cash", "card", "transfer"]).default("cash"),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

const openShiftSchema = z
  .object({
    openingFloatMinor: z.coerce.number().int().min(0),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("AFN"),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

const closeShiftSchema = z
  .object({
    shiftId: z.string().uuid(),
    countedCashMinor: z.coerce.number().int().min(0),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

const exchangeRateCreateSchema = z
  .object({
    baseCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
    quoteCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
    rateNumerator: z.coerce.number().int().min(1),
    rateDenominator: z.coerce.number().int().min(1).default(1),
  })
  .strict();

const expenseCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    approvalThresholdMinor: z.coerce.number().int().min(0).default(0),
  })
  .strict();

const supplierPaymentSchema = z
  .object({
    supplierId: z.string().uuid("Select a supplier."),
    amountMinor: z.coerce.number().int().min(1, "Amount must be positive."),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("AFN"),
    paymentMethod: z.enum(["cash", "card", "transfer"]).default("transfer"),
    referenceNo: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export async function getFinanceCompletionSnapshotAction() {
  try {
    const context = await requirePermission("finance:dashboard:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital associated with account." };
    }

    const supabase = await createSupabaseServerClient();
    const [cnRes, depRes, shiftRes, rateRes, catRes, spRes] = await Promise.all([
      supabase
        .from("credit_notes")
        .select("id, credit_note_no, invoice_id, amount_minor, currency, reason, status, created_by, created_at")
        .eq("hospital_id", context.hospitalId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("patient_deposits")
        .select("id, deposit_no, patient_id, amount_minor, applied_minor, refunded_minor, currency, payment_method, status, created_at")
        .eq("hospital_id", context.hospitalId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("cash_shifts")
        .select("id, shift_no, status, opening_float_minor, expected_cash_minor, counted_cash_minor, variance_minor, currency, opened_at, closed_at")
        .eq("hospital_id", context.hospitalId)
        .order("opened_at", { ascending: false })
        .limit(30),
      supabase
        .from("exchange_rates")
        .select("id, base_currency, quote_currency, rate_numerator, rate_denominator, effective_date, is_active")
        .eq("hospital_id", context.hospitalId)
        .eq("is_active", true)
        .order("effective_date", { ascending: false })
        .limit(20),
      supabase
        .from("expense_categories")
        .select("id, name, approval_threshold_minor, is_active")
        .eq("hospital_id", context.hospitalId)
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("supplier_payments")
        .select("id, payment_no, supplier_id, amount_minor, currency, payment_method, reference_no, paid_at")
        .eq("hospital_id", context.hospitalId)
        .order("paid_at", { ascending: false })
        .limit(50),
    ]);

    return {
      ok: true as const,
      creditNotes: cnRes.data ?? [],
      patientDeposits: depRes.data ?? [],
      cashShifts: shiftRes.data ?? [],
      exchangeRates: rateRes.data ?? [],
      expenseCategories: catRes.data ?? [],
      supplierPayments: spRes.data ?? [],
    };
  } catch {
    return { ok: false as const, error: "Could not load finance completion records." };
  }
}

export async function createCreditNoteAction(input: unknown) {
  try {
    const context = await requirePermission("finance:invoice:void");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = creditNoteCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid credit note." };
    }
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("credit_notes").insert({
      hospital_id: context.hospitalId,
      credit_note_no: `CN-${Date.now().toString(36).toUpperCase()}`,
      invoice_id: parsed.data.invoiceId,
      amount_minor: parsed.data.amountMinor,
      currency: parsed.data.currency,
      reason: parsed.data.reason,
      created_by: context.userId,
    });
    if (error) return { ok: false as const, error: "Could not create credit note." };
    revalidatePath("/app/finance");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}

export async function decideCreditNoteAction(input: unknown) {
  try {
    const context = await requirePermission("finance:discount:approve");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = creditNoteDecisionSchema.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: "Invalid decision." };

    const supabase = await createSupabaseServerClient();
    const { data: existing } = await supabase
      .from("credit_notes")
      .select("created_by")
      .eq("id", parsed.data.creditNoteId)
      .eq("hospital_id", context.hospitalId)
      .maybeSingle();

    if (!existing) return { ok: false as const, error: "Credit note not found." };
    if (existing.created_by === context.userId) {
      return { ok: false as const, error: "Creator cannot approve their own credit note." };
    }

    const { error } = await supabase
      .from("credit_notes")
      .update({
        status: parsed.data.decision,
        approved_by: context.userId,
        approved_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.creditNoteId)
      .eq("hospital_id", context.hospitalId);

    if (error) return { ok: false as const, error: "Could not update credit note." };
    revalidatePath("/app/finance");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}

export async function createPatientDepositAction(input: unknown) {
  try {
    const context = await requirePermission("finance:payment:create");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = patientDepositCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid deposit." };
    }
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("patient_deposits").insert({
      hospital_id: context.hospitalId,
      patient_id: parsed.data.patientId,
      deposit_no: `DEP-${Date.now().toString(36).toUpperCase()}`,
      amount_minor: parsed.data.amountMinor,
      currency: parsed.data.currency,
      payment_method: parsed.data.paymentMethod,
      received_by: context.userId,
      notes: parsed.data.notes ?? null,
    });
    if (error) return { ok: false as const, error: "Could not record deposit." };
    revalidatePath("/app/finance");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}

export async function openCashShiftAction(input: unknown) {
  try {
    const context = await requirePermission("finance:payment:create");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = openShiftSchema.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: "Invalid opening float." };

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("cash_shifts").insert({
      hospital_id: context.hospitalId,
      shift_no: `SHF-${Date.now().toString(36).toUpperCase()}`,
      cashier_id: context.userId,
      opening_float_minor: parsed.data.openingFloatMinor,
      expected_cash_minor: parsed.data.openingFloatMinor,
      currency: parsed.data.currency,
      notes: parsed.data.notes ?? null,
    });
    if (error) return { ok: false as const, error: "Could not open cash shift." };
    revalidatePath("/app/finance");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}

export async function closeCashShiftAction(input: unknown) {
  try {
    const context = await requirePermission("finance:payment:create");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = closeShiftSchema.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: "Invalid shift close payload." };

    const supabase = await createSupabaseServerClient();
    const { data: shift } = await supabase
      .from("cash_shifts")
      .select("expected_cash_minor")
      .eq("id", parsed.data.shiftId)
      .eq("hospital_id", context.hospitalId)
      .maybeSingle();
    if (!shift) return { ok: false as const, error: "Cash shift not found." };

    const variance = parsed.data.countedCashMinor - shift.expected_cash_minor;
    const { error } = await supabase
      .from("cash_shifts")
      .update({
        status: "closed",
        counted_cash_minor: parsed.data.countedCashMinor,
        variance_minor: variance,
        closed_at: new Date().toISOString(),
        notes: parsed.data.notes ?? null,
      })
      .eq("id", parsed.data.shiftId)
      .eq("hospital_id", context.hospitalId);
    if (error) return { ok: false as const, error: "Could not close cash shift." };
    revalidatePath("/app/finance");
    return { ok: true as const, varianceMinor: variance };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}

export async function createExchangeRateAction(input: unknown) {
  try {
    const context = await requirePermission("finance:price:manage");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = exchangeRateCreateSchema.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: "Invalid exchange rate." };

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("exchange_rates").insert({
      hospital_id: context.hospitalId,
      base_currency: parsed.data.baseCurrency,
      quote_currency: parsed.data.quoteCurrency,
      rate_numerator: parsed.data.rateNumerator,
      rate_denominator: parsed.data.rateDenominator,
      created_by: context.userId,
    });
    if (error) return { ok: false as const, error: "Could not save exchange rate." };
    revalidatePath("/app/finance");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}

export async function createExpenseCategoryAction(input: unknown) {
  try {
    const context = await requirePermission("finance:expense:create");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = expenseCategorySchema.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: "Invalid expense category." };

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("expense_categories").insert({
      hospital_id: context.hospitalId,
      name: parsed.data.name,
      approval_threshold_minor: parsed.data.approvalThresholdMinor,
    });
    if (error) return { ok: false as const, error: "Could not create expense category." };
    revalidatePath("/app/finance");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}

export async function createSupplierPaymentAction(input: unknown) {
  try {
    const context = await requirePermission("finance:payable:pay");
    if (!context.hospitalId) return { ok: false as const, error: "No hospital associated." };
    const parsed = supplierPaymentSchema.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: "Invalid supplier payment." };

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("supplier_payments").insert({
      hospital_id: context.hospitalId,
      supplier_id: parsed.data.supplierId,
      payment_no: `SP-${Date.now().toString(36).toUpperCase()}`,
      amount_minor: parsed.data.amountMinor,
      currency: parsed.data.currency,
      payment_method: parsed.data.paymentMethod,
      reference_no: parsed.data.referenceNo ?? null,
      paid_by: context.userId,
      notes: parsed.data.notes ?? null,
    });
    if (error) return { ok: false as const, error: "Could not record supplier payment." };
    revalidatePath("/app/finance");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Permission denied." };
  }
}
