import "server-only";

import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type CashierBillRow = {
  id: string;
  bill_no: string;
  category: string;
  patient_id: string | null;
  patient_name: string;
  patient_mrn: string;
  patient_phone: string;
  walk_in_name: string;
  visit_id: string | null;
  total_minor: number;
  discount_minor: number;
  paid_minor: number;
  balance_minor: number;
  status: string;
  created_at: string;
  lines: Array<{
    id: string;
    description: string;
    quantity: number;
    unit_price_minor: number;
    line_total_minor: number;
  }>;
};

export type OpenVisitCheckoutRow = {
  visitId: string;
  patientName: string;
  patientMrn: string;
  visitType: string;
  openedAt: string;
  bills: CashierBillRow[];
  totalBalanceMinor: number;
};

export type CashierPageData = {
  bills: CashierBillRow[];
  openVisits: OpenVisitCheckoutRow[];
  todayCollectionMinor: number;
  isAdmin: boolean;
};

export async function getCashierData(query = ""): Promise<CashierPageData> {
  const ctx = await requirePermission("billing:read");
  if (!ctx.hospitalId) {
    return { bills: [], openVisits: [], todayCollectionMinor: 0, isAdmin: false };
  }

  const supabase = await createSupabaseServerClient();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    { data: invoices },
    { data: lines },
    { data: patients },
    { data: openVisits },
    { data: todayPayments },
  ] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "id, bill_no, category, patient_id, walk_in_name, visit_id, total_minor, discount_minor, paid_minor, status, created_at",
      )
      .eq("hospital_id", ctx.hospitalId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("invoice_lines")
      .select("id, invoice_id, description, quantity, unit_price_minor, line_total_minor")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("patients")
      .select("id, mrn, full_name, phone")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("visits")
      .select("id, patient_id, type, opened_at")
      .eq("hospital_id", ctx.hospitalId)
      .eq("status", "open")
      .order("opened_at", { ascending: false })
      .limit(50),
    supabase
      .from("payments")
      .select("amount_minor")
      .eq("hospital_id", ctx.hospitalId)
      .gte("paid_at", todayStart.toISOString()),
  ]);

  const patientMap = new Map((patients ?? []).map((p) => [p.id, p]));
  const linesByInv = new Map<string, CashierBillRow["lines"]>();
  for (const l of lines ?? []) {
    const arr = linesByInv.get(l.invoice_id) ?? [];
    arr.push({
      id: l.id,
      description: l.description,
      quantity: l.quantity,
      unit_price_minor: l.unit_price_minor,
      line_total_minor: l.line_total_minor,
    });
    linesByInv.set(l.invoice_id, arr);
  }

  const mappedBills: CashierBillRow[] = (invoices ?? []).map((inv) => {
    const p = inv.patient_id ? patientMap.get(inv.patient_id) : null;
    const balance = Math.max(0, inv.total_minor - inv.discount_minor - inv.paid_minor);
    return {
      id: inv.id,
      bill_no: inv.bill_no,
      category: inv.category,
      patient_id: inv.patient_id,
      patient_name: p?.full_name ?? inv.walk_in_name ?? "Walk-in",
      patient_mrn: p?.mrn ?? "",
      patient_phone: p?.phone ?? "",
      walk_in_name: inv.walk_in_name,
      visit_id: inv.visit_id,
      total_minor: inv.total_minor,
      discount_minor: inv.discount_minor,
      paid_minor: inv.paid_minor,
      balance_minor: balance,
      status: inv.status,
      created_at: inv.created_at,
      lines: linesByInv.get(inv.id) ?? [],
    };
  });

  const q = query.trim().toLowerCase();
  const filteredBills = q
    ? mappedBills.filter(
        (b) =>
          b.bill_no.toLowerCase().includes(q) ||
          b.patient_name.toLowerCase().includes(q) ||
          b.patient_mrn.toLowerCase().includes(q) ||
          b.patient_phone.toLowerCase().includes(q),
      )
    : mappedBills;

  const visitBillsMap = new Map<string, CashierBillRow[]>();
  for (const b of mappedBills) {
    if (!b.visit_id) continue;
    const arr = visitBillsMap.get(b.visit_id) ?? [];
    arr.push(b);
    visitBillsMap.set(b.visit_id, arr);
  }

  const checkoutRows: OpenVisitCheckoutRow[] = (openVisits ?? []).map((v) => {
    const p = patientMap.get(v.patient_id);
    const bills = visitBillsMap.get(v.id) ?? [];
    const totalBalanceMinor = bills.reduce((s, b) => s + b.balance_minor, 0);
    return {
      visitId: v.id,
      patientName: p?.full_name ?? "Unknown",
      patientMrn: p?.mrn ?? "",
      visitType: v.type,
      openedAt: v.opened_at,
      bills,
      totalBalanceMinor,
    };
  });

  const todayCollectionMinor = (todayPayments ?? []).reduce(
    (sum, p) => sum + p.amount_minor,
    0,
  );

  return {
    bills: filteredBills,
    openVisits: checkoutRows,
    todayCollectionMinor,
    isAdmin: ctx.role === "hospital_admin",
  };
}

export async function collectPayment(input: {
  invoiceId: string;
  amountMinor: number;
}): Promise<{ ok: true; newStatus: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("payments:create");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (input.amountMinor <= 0) return { ok: false, error: "Amount must be greater than zero." };

  const admin = createSupabaseAdminClient();
  const { data: inv } = await admin
    .from("invoices")
    .select("id, total_minor, discount_minor, paid_minor, status")
    .eq("id", input.invoiceId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!inv) return { ok: false, error: "Bill not found." };
  if (inv.status === "cancelled") return { ok: false, error: "Bill is cancelled." };

  const balance = inv.total_minor - inv.discount_minor - inv.paid_minor;
  if (balance <= 0) return { ok: false, error: "Bill is already paid in full." };
  if (input.amountMinor > balance) {
    return { ok: false, error: `Amount exceeds remaining balance (${balance} AFN).` };
  }

  const { error: payErr } = await admin.from("payments").insert({
    hospital_id: ctx.hospitalId,
    invoice_id: inv.id,
    amount_minor: input.amountMinor,
    cashier_id: ctx.userId,
    created_by: ctx.userId,
  });

  if (payErr) return { ok: false, error: payErr.message };

  const newPaid = inv.paid_minor + input.amountMinor;
  const newStatus = newPaid >= inv.total_minor - inv.discount_minor ? "paid" : "partial";

  const { error: updErr } = await admin
    .from("invoices")
    .update({ paid_minor: newPaid, status: newStatus })
    .eq("id", inv.id)
    .eq("hospital_id", ctx.hospitalId);

  if (updErr) return { ok: false, error: updErr.message };

  return { ok: true, newStatus };
}

export async function applyAdminDiscount(input: {
  invoiceId: string;
  discountMinor: number;
  reason: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("billing:approve");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (!input.reason.trim()) return { ok: false, error: "Discount reason is required." };

  const admin = createSupabaseAdminClient();
  const { data: inv } = await admin
    .from("invoices")
    .select("id, total_minor, paid_minor, status")
    .eq("id", input.invoiceId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!inv) return { ok: false, error: "Bill not found." };
  if (input.discountMinor <= 0 || input.discountMinor > inv.total_minor - inv.paid_minor) {
    return { ok: false, error: "Invalid discount amount." };
  }

  const newStatus = inv.paid_minor >= inv.total_minor - input.discountMinor ? "paid" : inv.status;
  const { error } = await admin
    .from("invoices")
    .update({
      discount_minor: input.discountMinor,
      discount_reason: input.reason.trim(),
      discount_approved_by: ctx.userId,
      status: newStatus,
    })
    .eq("id", inv.id)
    .eq("hospital_id", ctx.hospitalId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function checkoutVisit(input: {
  visitId: string;
  unpaidReason?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("visits:checkout");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();
  const { data: bills } = await admin
    .from("invoices")
    .select("total_minor, discount_minor, paid_minor, status")
    .eq("hospital_id", ctx.hospitalId)
    .eq("visit_id", input.visitId)
    .neq("status", "cancelled");

  const unpaidBalance = (bills ?? []).reduce(
    (sum, b) => sum + Math.max(0, b.total_minor - b.discount_minor - b.paid_minor),
    0,
  );

  if (unpaidBalance > 0) {
    if (ctx.role !== "hospital_admin") {
      return {
        ok: false,
        error: `Visit has ${unpaidBalance} AFN unpaid. Only Hospital Admin can approve unpaid checkout.`,
      };
    }
    if (!input.unpaidReason?.trim()) {
      return { ok: false, error: "Written reason is required for unpaid checkout." };
    }
  }

  const { error } = await admin
    .from("visits")
    .update({ status: "closed", closed_at: new Date().toISOString() })
    .eq("id", input.visitId)
    .eq("hospital_id", ctx.hospitalId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
