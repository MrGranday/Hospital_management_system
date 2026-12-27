import "server-only";

import {
  availableRefundMinor,
  buildRefundApprovalPatch,
  calculateInvoiceStatus,
} from "@/lib/billing/refund-math";
import { sanitizeSearchQuery } from "@/lib/search/sanitize-search-query";
import { dayRangeInTimeZone, todayInTimeZone } from "@/lib/time/hospital-time";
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
  refundableMinor: number;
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

export type CashierRefundRow = {
  id: string;
  invoiceId: string;
  billNo: string;
  patientName: string;
  amountMinor: number;
  reason: string;
  status: string;
  createdAt: string;
  requestedBy: string;
};

export type CashierPageData = {
  bills: CashierBillRow[];
  openVisits: OpenVisitCheckoutRow[];
  refunds: CashierRefundRow[];
  todayCollectionMinor: number;
  isAdmin: boolean;
};

export async function getCashierData(query = ""): Promise<CashierPageData> {
  const ctx = await requirePermission("billing:read");
  if (!ctx.hospitalId) {
    return {
      bills: [],
      openVisits: [],
      refunds: [],
      todayCollectionMinor: 0,
      isAdmin: false,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: hospital } = await supabase
    .from("hospitals")
    .select("timezone")
    .eq("id", ctx.hospitalId)
    .maybeSingle();
  const todayRange = dayRangeInTimeZone(todayInTimeZone(hospital?.timezone ?? undefined));

  const [
    { data: recentInvoices },
    { data: lines },
    { data: patients },
    { data: openVisits },
    { data: todayPayments },
    { data: refunds },
    { data: profiles },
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
      .order("opened_at", { ascending: false }),
    supabase
      .from("payments")
      .select("amount_minor")
      .eq("hospital_id", ctx.hospitalId)
      .gte("paid_at", todayRange.startIso)
      .lt("paid_at", todayRange.endExclusiveIso),
    supabase
      .from("refunds")
      .select("id, invoice_id, amount_minor, reason, status, created_at, created_by")
      .eq("hospital_id", ctx.hospitalId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("profiles")
      .select("user_id, full_name")
      .eq("hospital_id", ctx.hospitalId),
  ]);

  const invoiceSelect =
    "id, bill_no, category, patient_id, walk_in_name, visit_id, total_minor, discount_minor, paid_minor, status, created_at";
  const invoiceById = new Map((recentInvoices ?? []).map((inv) => [inv.id, inv]));
  const openVisitIds = (openVisits ?? []).map((v) => v.id);

  const searchQ = sanitizeSearchQuery(query.trim()).toLowerCase();
  const matchedPatientIds = searchQ
    ? (patients ?? [])
        .filter(
          (p) =>
            p.full_name.toLowerCase().includes(searchQ) ||
            p.mrn.toLowerCase().includes(searchQ) ||
            p.phone.toLowerCase().includes(searchQ),
        )
        .slice(0, 50)
        .map((p) => p.id)
    : [];

  const [visitBillsResult, searchBillsResult] = await Promise.all([
    openVisitIds.length > 0
      ? supabase
          .from("invoices")
          .select(invoiceSelect)
          .eq("hospital_id", ctx.hospitalId)
          .neq("status", "cancelled")
          .in("visit_id", openVisitIds)
      : Promise.resolve({ data: [] as typeof recentInvoices }),
    searchQ
      ? (() => {
          const orParts = [
            `bill_no.ilike.%${searchQ}%`,
            `walk_in_name.ilike.%${searchQ}%`,
            ...(matchedPatientIds.length > 0
              ? [`patient_id.in.(${matchedPatientIds.join(",")})`]
              : []),
          ];
          return supabase
            .from("invoices")
            .select(invoiceSelect)
            .eq("hospital_id", ctx.hospitalId)
            .neq("status", "cancelled")
            .or(orParts.join(","))
            .order("created_at", { ascending: false })
            .limit(100);
        })()
      : Promise.resolve({ data: [] as typeof recentInvoices }),
  ]);
  for (const inv of [...(visitBillsResult.data ?? []), ...(searchBillsResult.data ?? [])]) {
    invoiceById.set(inv.id, inv);
  }
  const invoices = [...invoiceById.values()].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );

  const patientMap = new Map((patients ?? []).map((p) => [p.id, p]));
  const pendingRefundsByInvoice = new Map<string, number>();
  for (const refund of refunds ?? []) {
    if (refund.status !== "pending") continue;
    pendingRefundsByInvoice.set(
      refund.invoice_id,
      (pendingRefundsByInvoice.get(refund.invoice_id) ?? 0) + refund.amount_minor,
    );
  }
  const profileMap = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name]));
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
      refundableMinor: availableRefundMinor(
        inv.paid_minor,
        pendingRefundsByInvoice.get(inv.id) ?? 0,
      ),
      status: inv.status,
      created_at: inv.created_at,
      lines: linesByInv.get(inv.id) ?? [],
    };
  });

  const billById = new Map(mappedBills.map((bill) => [bill.id, bill]));
  const refundInvoiceIds = [...new Set((refunds ?? []).map((r) => r.invoice_id))];
  const { data: refundInvoices } =
    refundInvoiceIds.length > 0
      ? await supabase
          .from("invoices")
          .select("id, bill_no, patient_id, walk_in_name")
          .eq("hospital_id", ctx.hospitalId)
          .in("id", refundInvoiceIds)
      : { data: [] };
  const refundInvoiceMap = new Map((refundInvoices ?? []).map((inv) => [inv.id, inv]));
  const mappedRefunds: CashierRefundRow[] = (refunds ?? []).map((refund) => {
    const bill = billById.get(refund.invoice_id);
    const inv = refundInvoiceMap.get(refund.invoice_id);
    const patient = inv?.patient_id ? patientMap.get(inv.patient_id) : null;
    return {
      id: refund.id,
      invoiceId: refund.invoice_id,
      billNo: bill?.bill_no ?? inv?.bill_no ?? "",
      patientName:
        bill?.patient_name ?? patient?.full_name ?? inv?.walk_in_name ?? "Unknown",
      amountMinor: refund.amount_minor,
      reason: refund.reason,
      status: refund.status,
      createdAt: refund.created_at,
      requestedBy: refund.created_by
        ? profileMap.get(refund.created_by) ?? "Staff"
        : "Staff",
    };
  });

  const q = searchQ;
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
    refunds: mappedRefunds,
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

  const newPaid = inv.paid_minor + input.amountMinor;
  const newStatus = calculateInvoiceStatus(inv.total_minor, inv.discount_minor, newPaid);

  const { data: updated, error: updErr } = await admin
    .from("invoices")
    .update({ paid_minor: newPaid, status: newStatus })
    .eq("id", inv.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("paid_minor", inv.paid_minor)
    .eq("discount_minor", inv.discount_minor)
    .eq("status", inv.status)
    .select("id")
    .maybeSingle();

  if (updErr) return { ok: false, error: updErr.message };
  if (!updated) {
    return { ok: false, error: "Bill changed while collecting payment. Refresh and try again." };
  }

  const { error: payErr } = await admin.from("payments").insert({
    hospital_id: ctx.hospitalId,
    invoice_id: inv.id,
    amount_minor: input.amountMinor,
    cashier_id: ctx.userId,
    created_by: ctx.userId,
  });

  if (payErr) {
    await admin
      .from("invoices")
      .update({ paid_minor: inv.paid_minor, status: inv.status })
      .eq("id", inv.id)
      .eq("hospital_id", ctx.hospitalId)
      .eq("paid_minor", newPaid)
      .eq("status", newStatus);
    return { ok: false, error: payErr.message };
  }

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
    .select("id, total_minor, discount_minor, paid_minor, status")
    .eq("id", input.invoiceId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!inv) return { ok: false, error: "Bill not found." };
  if (inv.status === "cancelled") return { ok: false, error: "Bill is cancelled." };
  if (input.discountMinor <= 0 || input.discountMinor > inv.total_minor - inv.paid_minor) {
    return { ok: false, error: "Invalid discount amount." };
  }

  const newStatus = calculateInvoiceStatus(
    inv.total_minor,
    input.discountMinor,
    inv.paid_minor,
  );
  const { data: updated, error } = await admin
    .from("invoices")
    .update({
      discount_minor: input.discountMinor,
      discount_reason: input.reason.trim(),
      discount_approved_by: ctx.userId,
      status: newStatus,
    })
    .eq("id", inv.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("paid_minor", inv.paid_minor)
    .eq("discount_minor", inv.discount_minor)
    .eq("status", inv.status)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!updated) {
    return { ok: false, error: "Bill changed while applying discount. Refresh and try again." };
  }
  return { ok: true };
}

export async function checkoutVisit(input: {
  visitId: string;
  unpaidReason?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("visits:checkout");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();
  const { data: visit } = await admin
    .from("visits")
    .select("id, status")
    .eq("id", input.visitId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();
  if (!visit) return { ok: false, error: "Visit not found." };
  if (visit.status !== "open") return { ok: false, error: "Visit is already closed." };

  const { data: activeAdmission } = await admin
    .from("admissions")
    .select("id")
    .eq("hospital_id", ctx.hospitalId)
    .eq("visit_id", input.visitId)
    .is("discharged_at", null)
    .maybeSingle();
  if (activeAdmission) {
    return { ok: false, error: "Discharge and release the bed before checking out this visit." };
  }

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
  const unpaidReason = input.unpaidReason?.trim() ?? "";

  if (unpaidBalance > 0) {
    if (ctx.role !== "hospital_admin") {
      return {
        ok: false,
        error: `Visit has ${unpaidBalance} AFN unpaid. Only Hospital Admin can approve unpaid checkout.`,
      };
    }
    if (!unpaidReason) {
      return { ok: false, error: "Written reason is required for unpaid checkout." };
    }
  }

  const closedAt = new Date().toISOString();
  const { error } = await admin
    .from("visits")
    .update({ status: "closed", closed_at: closedAt })
    .eq("id", input.visitId)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", "open");

  if (error) return { ok: false, error: error.message };

  if (unpaidBalance > 0) {
    const { error: auditErr } = await admin.schema("audit").from("events").insert({
      hospital_id: ctx.hospitalId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "UNPAID_CHECKOUT_APPROVED",
      table_name: "public.visits",
      record_id: input.visitId,
      after: { unpaid_balance_minor: unpaidBalance },
      reason: unpaidReason,
    });
    if (auditErr) {
      await admin
        .from("visits")
        .update({ status: "open", closed_at: null })
        .eq("id", input.visitId)
        .eq("hospital_id", ctx.hospitalId)
        .eq("status", "closed")
        .eq("closed_at", closedAt);
      return { ok: false, error: "Could not record unpaid checkout reason." };
    }
  }

  return { ok: true };
}

export async function requestRefund(input: {
  invoiceId: string;
  amountMinor: number;
  reason: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("payments:create");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (!input.reason.trim()) return { ok: false, error: "Refund reason is required." };

  const admin = createSupabaseAdminClient();
  const { data: inv } = await admin
    .from("invoices")
    .select("id, paid_minor, status")
    .eq("id", input.invoiceId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!inv) return { ok: false, error: "Bill not found." };
  if (inv.status === "cancelled") return { ok: false, error: "Bill is cancelled." };

  const { data: pendingRefunds } = await admin
    .from("refunds")
    .select("amount_minor")
    .eq("hospital_id", ctx.hospitalId)
    .eq("invoice_id", inv.id)
    .eq("status", "pending");

  const pendingMinor = (pendingRefunds ?? []).reduce((sum, r) => sum + r.amount_minor, 0);
  const refundableMinor = availableRefundMinor(inv.paid_minor, pendingMinor);
  if (refundableMinor <= 0) {
    return { ok: false, error: "This bill has no refundable collected amount." };
  }
  if (input.amountMinor > refundableMinor) {
    return {
      ok: false,
      error: `Refund exceeds refundable collected amount (${refundableMinor} AFN).`,
    };
  }

  const { error } = await admin.from("refunds").insert({
    hospital_id: ctx.hospitalId,
    invoice_id: inv.id,
    amount_minor: input.amountMinor,
    reason: input.reason.trim(),
    status: "pending",
    created_by: ctx.userId,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function reviewRefund(input: {
  refundId: string;
  decision: "approved" | "rejected";
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("billing:approve");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();
  const { data: refund } = await admin
    .from("refunds")
    .select("id, invoice_id, amount_minor, reason, status")
    .eq("id", input.refundId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!refund) return { ok: false, error: "Refund request not found." };
  if (refund.status !== "pending") {
    return { ok: false, error: "Refund request was already reviewed." };
  }

  const nowIso = new Date().toISOString();

  if (input.decision === "rejected") {
    const { data: rejected, error } = await admin
      .from("refunds")
      .update({ status: "rejected", updated_at: nowIso })
      .eq("id", refund.id)
      .eq("hospital_id", ctx.hospitalId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!rejected) return { ok: false, error: "Refund request was already reviewed." };
    return { ok: true };
  }

  const { data: inv } = await admin
    .from("invoices")
    .select(
      "id, total_minor, discount_minor, paid_minor, status, cancel_reason, cancelled_at, cancelled_by",
    )
    .eq("id", refund.invoice_id)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!inv) return { ok: false, error: "Bill not found." };
  if (inv.status === "cancelled") {
    return { ok: false, error: "Cancelled bill cannot be refunded." };
  }

  const patchResult = buildRefundApprovalPatch({
    totalMinor: inv.total_minor,
    discountMinor: inv.discount_minor,
    paidMinor: inv.paid_minor,
    amountMinor: refund.amount_minor,
    reason: refund.reason,
    approverId: ctx.userId,
    approvedAtIso: nowIso,
  });
  if (!patchResult.ok) return patchResult;

  const { data: updatedInv, error: invErr } = await admin
    .from("invoices")
    .update(patchResult.patch)
    .eq("id", inv.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("paid_minor", inv.paid_minor)
    .eq("discount_minor", inv.discount_minor)
    .eq("status", inv.status)
    .select("id")
    .maybeSingle();

  if (invErr) return { ok: false, error: invErr.message };
  if (!updatedInv) {
    return { ok: false, error: "Bill changed while reviewing. Refresh and try again." };
  }

  const { data: approved, error: refundErr } = await admin
    .from("refunds")
    .update({
      status: "approved",
      approved_by: ctx.userId,
      approved_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", refund.id)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (refundErr || !approved) {
    await admin
      .from("invoices")
      .update({
        paid_minor: inv.paid_minor,
        status: inv.status,
        cancel_reason: inv.cancel_reason,
        cancelled_at: inv.cancelled_at,
        cancelled_by: inv.cancelled_by,
      })
      .eq("id", inv.id)
      .eq("hospital_id", ctx.hospitalId);
    return {
      ok: false,
      error: refundErr?.message ?? "Refund request was already reviewed.",
    };
  }

  return { ok: true };
}
