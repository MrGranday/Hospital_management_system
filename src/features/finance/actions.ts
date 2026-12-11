"use server";

import { revalidatePath } from "next/cache";

import { expenseCreateSchema } from "@/features/finance/schema";
import type {
  ExpensePaymentMethod,
  ExpenseStatus,
  FinanceCategorySlice,
  FinanceExpense,
  FinanceInvoice,
  FinanceMethodSlice,
  FinanceSnapshotResult,
  FinanceTrendPoint,
} from "@/features/finance/finance-types";
import { hasPermission, requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to perform this action.";

const METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  transfer: "Bank transfer",
  cheque: "Cheque",
  other: "Other",
};

function revalidateFinance() {
  revalidatePath("/app/finance");
}

function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function monthKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(value: Date): string {
  return value.toLocaleDateString("en", { month: "short" });
}

function parseStatus(value: string): ExpenseStatus {
  return value === "paid" || value === "overdue" || value === "void" ? value : "pending";
}

function parseMethod(value: string): ExpensePaymentMethod {
  return value === "card" || value === "transfer" || value === "cheque" || value === "other"
    ? value
    : "cash";
}

export async function getFinanceSnapshotAction(): Promise<FinanceSnapshotResult> {
  try {
    const context = await requirePermission("finance:dashboard:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const hospitalId = context.hospitalId;
    const canReadInvoices = hasPermission(context, "finance:invoice:read");
    const supabase = await createSupabaseServerClient();

    const now = new Date();
    const currentMonthStart = monthStart(now);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const windowStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const lastThirtyDays = new Date(now.getTime() - 30 * 86_400_000);

    const hospitalQuery = supabase
      .from("hospitals")
      .select("currency")
      .eq("id", hospitalId)
      .maybeSingle();

    const expensesQuery = supabase
      .from("expenses")
      .select(
        "id, expense_no, category, description, amount_minor, currency, vendor, payment_method, status, expense_date, paid_at, notes",
      )
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .order("expense_date", { ascending: false })
      .limit(200);

    const invoicesQuery = canReadInvoices
      ? supabase.rpc("list_invoices", { p_limit: 500 })
      : Promise.resolve({ data: [], error: null });

    const paymentsQuery = canReadInvoices
      ? supabase
          .from("payments")
          .select("amount_minor, currency, payment_method, paid_at")
          .eq("hospital_id", hospitalId)
          .is("deleted_at", null)
          .gte("paid_at", windowStart.toISOString())
      : Promise.resolve({ data: [], error: null });

    const [hospitalResult, expenseResult, invoiceResult, paymentResult] = await Promise.all([
      hospitalQuery,
      expensesQuery,
      invoicesQuery,
      paymentsQuery,
    ]);

    if (expenseResult.error) {
      return { ok: false, error: "Could not load expenses. Try again." };
    }
    if (invoiceResult.error) {
      return { ok: false, error: "Could not load invoices. Try again." };
    }
    if (paymentResult.error) {
      return { ok: false, error: "Could not load payments. Try again." };
    }

    const currency = (hospitalResult.data?.currency ?? "AFN").trim();
    const expenses: FinanceExpense[] = (expenseResult.data ?? []).map((row) => ({
      id: row.id,
      expenseNo: row.expense_no,
      category: row.category,
      description: row.description,
      amountMinor: row.amount_minor,
      currency: row.currency.trim(),
      vendor: row.vendor,
      paymentMethod: parseMethod(row.payment_method),
      status: parseStatus(row.status),
      expenseDate: row.expense_date,
      paidAt: row.paid_at,
      notes: row.notes,
    }));

    const invoices: FinanceInvoice[] = (invoiceResult.data ?? []).map((row) => {
      const paidMinor = Number(row.paid_minor);
      const creditMinor = Number(row.credit_minor);
      return {
        id: row.id,
        number: row.invoice_no,
        patientName: row.patient_name,
        status: row.status,
        issuedAt: row.issued_at,
        createdAt: row.created_at,
        totalMinor: row.total_minor,
        paidMinor,
        creditMinor,
        balanceMinor: Math.max(0, row.total_minor - paidMinor - creditMinor),
        currency: row.currency.trim(),
      };
    });

    const payments = paymentResult.data ?? [];

    const trend: FinanceTrendPoint[] = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const start = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = monthKey(start);
      const revenueMinor = invoices
        .filter((invoice) => {
          if (invoice.status === "draft" || invoice.status === "voided") return false;
          const issued = new Date(invoice.issuedAt ?? invoice.createdAt);
          return monthKey(issued) === key;
        })
        .reduce((sum, invoice) => sum + invoice.totalMinor, 0);
      const expenseMinor = expenses
        .filter((expense) => {
          if (expense.status === "void") return false;
          return monthKey(new Date(expense.expenseDate)) === key;
        })
        .reduce((sum, expense) => sum + expense.amountMinor, 0);
      trend.push({
        key,
        label: monthLabel(start),
        revenueMinor,
        expenseMinor,
        profitMinor: revenueMinor - expenseMinor,
      });
    }

    const categoryTotals = new Map<string, number>();
    for (const expense of expenses) {
      if (expense.status === "void") continue;
      if (new Date(expense.expenseDate) < currentMonthStart) continue;
      categoryTotals.set(
        expense.category,
        (categoryTotals.get(expense.category) ?? 0) + expense.amountMinor,
      );
    }
    const byCategory: FinanceCategorySlice[] = Array.from(categoryTotals.entries())
      .map(([category, amountMinor]) => ({ category, amountMinor }))
      .sort((a, b) => b.amountMinor - a.amountMinor);

    const methodTotals = new Map<ExpensePaymentMethod, number>();
    for (const payment of payments) {
      if (new Date(payment.paid_at) < lastThirtyDays) continue;
      const method = parseMethod(payment.payment_method);
      methodTotals.set(method, (methodTotals.get(method) ?? 0) + payment.amount_minor);
    }
    const byMethod: FinanceMethodSlice[] = Array.from(methodTotals.entries())
      .map(([method, amountMinor]) => ({ method, label: METHOD_LABELS[method], amountMinor }))
      .sort((a, b) => b.amountMinor - a.amountMinor);

    const revenueMonthMinor = invoices
      .filter((invoice) => {
        if (invoice.status === "draft" || invoice.status === "voided") return false;
        return new Date(invoice.issuedAt ?? invoice.createdAt) >= currentMonthStart;
      })
      .reduce((sum, invoice) => sum + invoice.totalMinor, 0);

    const collectedTodayMinor = payments
      .filter((payment) => new Date(payment.paid_at) >= todayStart)
      .reduce((sum, payment) => sum + payment.amount_minor, 0);

    const outstandingMinor = invoices
      .filter((invoice) => invoice.status !== "voided" && invoice.status !== "draft")
      .reduce((sum, invoice) => sum + invoice.balanceMinor, 0);

    const expenseMonthMinor = expenses
      .filter((expense) => {
        if (expense.status === "void") return false;
        return new Date(expense.expenseDate) >= currentMonthStart;
      })
      .reduce((sum, expense) => sum + expense.amountMinor, 0);

    const pendingExpenseMinor = expenses
      .filter((expense) => expense.status === "pending" || expense.status === "overdue")
      .reduce((sum, expense) => sum + expense.amountMinor, 0);

    return {
      ok: true,
      snapshot: {
        currency,
        expenses,
        invoices,
        trend,
        byCategory,
        byMethod,
        stats: {
          revenueMonthMinor,
          collectedTodayMinor,
          outstandingMinor,
          expenseMonthMinor,
          pendingExpenseMinor,
          netMonthMinor: revenueMonthMinor - expenseMonthMinor,
          invoiceCount: invoices.length,
          unpaidInvoiceCount: invoices.filter((invoice) => invoice.balanceMinor > 0).length,
        },
        capabilities: {
          canReadInvoices,
          canCreateExpense: hasPermission(context, "finance:expense:create"),
          canPayExpense: hasPermission(context, "finance:expense:approve"),
          canExport: hasPermission(context, "finance:report:export"),
        },
      },
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createExpenseAction(input: unknown): Promise<ActionResult> {
  try {
    await requirePermission("finance:expense:create");
    const parsed = expenseCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the expense details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_expense", {
      p_category: parsed.data.category,
      p_description: parsed.data.description,
      p_amount_minor: parsed.data.amountMinor,
      p_currency: parsed.data.currency,
      p_vendor: parsed.data.vendor ?? "",
      p_payment_method: parsed.data.paymentMethod,
      p_expense_date: parsed.data.expenseDate,
      p_notes: parsed.data.notes ?? "",
    });

    if (error) return { ok: false, error: error.message || "Could not record the expense." };
    revalidateFinance();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function payExpenseAction(expenseId: string): Promise<ActionResult> {
  try {
    await requirePermission("finance:expense:approve");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("pay_expense", { p_expense_id: expenseId });
    if (error) return { ok: false, error: error.message || "Could not pay the expense." };
    revalidateFinance();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}
