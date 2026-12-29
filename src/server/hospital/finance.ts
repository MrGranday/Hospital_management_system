import "server-only";

import {
  dayRangeInTimeZone,
  isValidIsoDate,
  todayInTimeZone,
} from "@/lib/time/hospital-time";
import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type FinanceReportData = {
  fromDate: string;
  toDate: string;
  incomeBySource: Record<string, number>;
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  totalMedicinePurchasesMinor: number;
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
  const supabase = await createSupabaseServerClient();
  const admin = ctx.hospitalId ? createSupabaseAdminClient(ctx.userId) : null;
  const { data: hospital } = ctx.hospitalId
    ? await supabase
        .from("hospitals")
        .select("timezone")
        .eq("id", ctx.hospitalId)
        .maybeSingle()
    : { data: null };
  const timeZone = hospital?.timezone ?? undefined;
  const today = todayInTimeZone(timeZone);
  const fallbackFrom = `${today.slice(0, 8)}01`;
  const from = fromDate && isValidIsoDate(fromDate) ? fromDate : fallbackFrom;
  const to = toDate && isValidIsoDate(toDate) ? toDate : today;

  if (!ctx.hospitalId || from > to) {
    return {
      fromDate: from,
      toDate: to,
      incomeBySource: {},
      totalIncomeMinor: 0,
      totalExpensesMinor: 0,
      totalMedicinePurchasesMinor: 0,
      totalRefundsMinor: 0,
      netMinor: 0,
      outstandingMinor: 0,
      collectionByCashier: [],
      expenses: [],
      categories: [],
    };
  }

  const fromRange = dayRangeInTimeZone(from, timeZone);
  const toRange = dayRangeInTimeZone(to, timeZone);
  const fromIso = fromRange.startIso;
  const toExclusiveIso = toRange.endExclusiveIso;

  const [
    { data: payments },
    { data: invoices },
    { data: expenses },
    { data: refunds },
    { data: categories },
    { data: profiles },
    { data: stockReceipts },
  ] = await Promise.all([
    supabase
      .from("payments")
      .select("invoice_id, amount_minor, cashier_id, paid_at")
      .eq("hospital_id", ctx.hospitalId)
      .gte("paid_at", fromIso)
      .lt("paid_at", toExclusiveIso),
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
      .select("amount_minor, approved_at")
      .eq("hospital_id", ctx.hospitalId)
      .eq("status", "approved")
      .gte("approved_at", fromIso)
      .lt("approved_at", toExclusiveIso),
    supabase
      .from("expense_categories")
      .select("id, name")
      .eq("hospital_id", ctx.hospitalId)
      .order("name"),
    (admin ?? supabase)
      .from("profiles")
      .select("user_id, full_name")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("stock_movements")
      .select("batch_id, quantity_change")
      .eq("hospital_id", ctx.hospitalId)
      .eq("movement_type", "receive")
      .gt("quantity_change", 0)
      .gte("created_at", fromIso)
      .lt("created_at", toExclusiveIso),
  ]);

  const receiptBatchIds = [
    ...new Set(
      (stockReceipts ?? [])
        .map((movement) => movement.batch_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const { data: purchaseBatches } =
    receiptBatchIds.length > 0
      ? await supabase
          .from("item_batches")
          .select("id, purchase_price_minor")
          .eq("hospital_id", ctx.hospitalId)
          .in("id", receiptBatchIds)
      : { data: [] as Array<{ id: string; purchase_price_minor: number }> };
  const purchasePriceMap = new Map(
    (purchaseBatches ?? []).map((batch) => [batch.id, batch.purchase_price_minor]),
  );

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
  const totalMedicinePurchasesMinor = (stockReceipts ?? []).reduce((sum, movement) => {
    const unitCost = movement.batch_id ? purchasePriceMap.get(movement.batch_id) ?? 0 : 0;
    return sum + movement.quantity_change * unitCost;
  }, 0);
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
    totalMedicinePurchasesMinor,
    totalRefundsMinor,
    netMinor:
      totalIncomeMinor -
      totalExpensesMinor -
      totalMedicinePurchasesMinor -
      totalRefundsMinor,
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
