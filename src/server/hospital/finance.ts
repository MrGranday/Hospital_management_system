import "server-only";

import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type FinanceReportData = {
  fromDate: string;
  toDate: string;
  incomeBySource: Record<string, number>;
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  totalRefundsMinor: number;
  netMinor: number;
  outstandingMinor: number;
  collectionByCashier: Array<{ cashierName: string; amountMinor: number }>;
  expenses: Array<{
    id: string;
    categoryName: string;
    amount_minor: number;
    expense_date: string;
    note: string;
  }>;
  categories: Array<{ id: string; name: string }>;
};

export async function getFinanceReport(
  fromDate?: string,
  toDate?: string,
): Promise<FinanceReportData> {
  const ctx = await requirePermission("finance:read");
  const today = new Date().toISOString().slice(0, 10);
  const from = fromDate || today.slice(0, 8) + "01";
  const to = toDate || today;

  if (!ctx.hospitalId) {
    return {
      fromDate: from,
      toDate: to,
      incomeBySource: {},
      totalIncomeMinor: 0,
      totalExpensesMinor: 0,
      totalRefundsMinor: 0,
      netMinor: 0,
      outstandingMinor: 0,
      collectionByCashier: [],
      expenses: [],
      categories: [],
    };
  }

  const supabase = await createSupabaseServerClient();
  const fromIso = `${from}T00:00:00.000Z`;
  const toIso = `${to}T23:59:59.999Z`;

  const [
    { data: payments },
    { data: invoices },
    { data: expenses },
    { data: refunds },
    { data: categories },
    { data: profiles },
  ] = await Promise.all([
    supabase
      .from("payments")
      .select("invoice_id, amount_minor, cashier_id, paid_at")
      .eq("hospital_id", ctx.hospitalId)
      .gte("paid_at", fromIso)
      .lte("paid_at", toIso),
    supabase
      .from("invoices")
      .select("id, category, total_minor, discount_minor, paid_minor, status")
      .eq("hospital_id", ctx.hospitalId)
      .neq("status", "cancelled"),
    supabase
      .from("expenses")
      .select("id, category_id, amount_minor, spent_on, description")
      .eq("hospital_id", ctx.hospitalId)
      .gte("spent_on", from)
      .lte("spent_on", to)
      .order("spent_on", { ascending: false }),
    supabase
      .from("refunds")
      .select("amount_minor, created_at")
      .eq("hospital_id", ctx.hospitalId)
      .gte("created_at", fromIso)
      .lte("created_at", toIso),
    supabase
      .from("expense_categories")
      .select("id, name")
      .eq("hospital_id", ctx.hospitalId)
      .order("name"),
    supabase
      .from("profiles")
      .select("user_id, full_name")
      .eq("hospital_id", ctx.hospitalId),
  ]);

  const invCatMap = new Map((invoices ?? []).map((i) => [i.id, i.category]));
  const catMap = new Map((categories ?? []).map((c) => [c.id, c.name]));
  const nameMap = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name]));

  const incomeBySource: Record<string, number> = {
    appointment: 0,
    pharmacy_patient: 0,
    pharmacy_walkin: 0,
    lab_patient: 0,
    lab_walkin: 0,
    bed_stay: 0,
    other: 0,
  };

  const cashierTotals = new Map<string, number>();
  let totalIncomeMinor = 0;

  for (const p of payments ?? []) {
    const cat = invCatMap.get(p.invoice_id) ?? "other";
    incomeBySource[cat] = (incomeBySource[cat] ?? 0) + p.amount_minor;
    totalIncomeMinor += p.amount_minor;
    cashierTotals.set(
      p.cashier_id,
      (cashierTotals.get(p.cashier_id) ?? 0) + p.amount_minor,
    );
  }

  const totalExpensesMinor = (expenses ?? []).reduce((s, e) => s + e.amount_minor, 0);
  const totalRefundsMinor = (refunds ?? []).reduce((s, r) => s + r.amount_minor, 0);
  const outstandingMinor = (invoices ?? []).reduce(
    (s, i) => s + Math.max(0, i.total_minor - i.discount_minor - i.paid_minor),
    0,
  );

  return {
    fromDate: from,
    toDate: to,
    incomeBySource,
    totalIncomeMinor,
    totalExpensesMinor,
    totalRefundsMinor,
    netMinor: totalIncomeMinor - totalExpensesMinor - totalRefundsMinor,
    outstandingMinor,
    collectionByCashier: [...cashierTotals.entries()].map(([id, amountMinor]) => ({
      cashierName: nameMap.get(id) ?? "Cashier",
      amountMinor,
    })),
    expenses: (expenses ?? []).map((e) => ({
      id: e.id,
      categoryName: e.category_id ? catMap.get(e.category_id) ?? "General" : "General",
      amount_minor: e.amount_minor,
      expense_date: e.spent_on,
      note: e.description,
    })),
    categories: categories ?? [],
  };
}
