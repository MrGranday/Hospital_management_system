"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

const stockRequestCreateSchema = z
  .object({
    department: z.string().trim().min(2, "Select a department.").max(80),
    itemId: z.string().uuid("Select an item."),
    requestedQty: z.coerce.number().int().min(1, "Quantity must be at least 1."),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

const stockRequestDecisionSchema = z
  .object({
    requestId: z.string().uuid(),
    decision: z.enum(["approved", "issued", "rejected"]),
    rejectReason: z.string().trim().max(300).optional(),
  })
  .strict();

const stockCountCreateSchema = z
  .object({
    itemId: z.string().uuid("Select an item."),
    systemQty: z.coerce.number().int().min(0),
    countedQty: z.coerce.number().int().min(0),
    reason: z.string().trim().max(300).optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export type StockRequestRow = {
  id: string;
  requestNo: string;
  department: string;
  status: string;
  notes: string | null;
  rejectReason: string | null;
  createdAt: string;
  itemCount: number;
  totalQty: number;
};

export type StockCountRow = {
  id: string;
  countNo: string;
  status: string;
  notes: string | null;
  createdAt: string;
  totalVariance: number;
};

export async function listStockRequestsAndCountsAction() {
  try {
    const context = await requirePermission("inventory:item:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital associated with account." };
    }

    const supabase = await createSupabaseServerClient();
    const [reqRes, lineRes, countRes, countLineRes] = await Promise.all([
      supabase
        .from("stock_requests")
        .select("id, request_no, department, status, notes, reject_reason, created_at")
        .eq("hospital_id", context.hospitalId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("stock_request_lines")
        .select("request_id, requested_qty")
        .eq("hospital_id", context.hospitalId),
      supabase
        .from("stock_counts")
        .select("id, count_no, status, notes, created_at")
        .eq("hospital_id", context.hospitalId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("stock_count_lines")
        .select("count_id, variance_qty")
        .eq("hospital_id", context.hospitalId),
    ]);

    const linesByReq = new Map<string, { count: number; qty: number }>();
    for (const l of lineRes.data ?? []) {
      const cur = linesByReq.get(l.request_id) ?? { count: 0, qty: 0 };
      cur.count += 1;
      cur.qty += l.requested_qty;
      linesByReq.set(l.request_id, cur);
    }

    const varianceByCount = new Map<string, number>();
    for (const cl of countLineRes.data ?? []) {
      varianceByCount.set(cl.count_id, (varianceByCount.get(cl.count_id) ?? 0) + cl.variance_qty);
    }

    const requests: StockRequestRow[] = (reqRes.data ?? []).map((r) => {
      const agg = linesByReq.get(r.id) ?? { count: 0, qty: 0 };
      return {
        id: r.id,
        requestNo: r.request_no,
        department: r.department,
        status: r.status,
        notes: r.notes,
        rejectReason: r.reject_reason,
        createdAt: r.created_at,
        itemCount: agg.count,
        totalQty: agg.qty,
      };
    });

    const counts: StockCountRow[] = (countRes.data ?? []).map((c) => ({
      id: c.id,
      countNo: c.count_no,
      status: c.status,
      notes: c.notes,
      createdAt: c.created_at,
      totalVariance: varianceByCount.get(c.id) ?? 0,
    }));

    return { ok: true as const, requests, counts };
  } catch {
    return { ok: false as const, error: "Could not load stock requests and counts." };
  }
}

export async function createStockRequestAction(input: unknown) {
  try {
    const context = await requirePermission("inventory:requisition:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital associated with account." };
    }

    const parsed = stockRequestCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid stock request." };
    }

    const requestNo = `SR-${Date.now().toString(36).toUpperCase()}`;
    const supabase = await createSupabaseServerClient();
    const { data: reqRow, error: reqError } = await supabase
      .from("stock_requests")
      .insert({
        hospital_id: context.hospitalId,
        request_no: requestNo,
        department: parsed.data.department,
        requested_by: context.userId,
        notes: parsed.data.notes ?? null,
      })
      .select("id")
      .single();

    if (reqError || !reqRow) {
      return { ok: false as const, error: "Could not create stock request." };
    }

    const { error: lineError } = await supabase.from("stock_request_lines").insert({
      hospital_id: context.hospitalId,
      request_id: reqRow.id,
      item_id: parsed.data.itemId,
      requested_qty: parsed.data.requestedQty,
    });

    if (lineError) {
      return { ok: false as const, error: "Could not save stock request line." };
    }

    revalidatePath("/app/inventory");
    return { ok: true as const, requestNo };
  } catch {
    return { ok: false as const, error: "You do not have permission to create stock requests." };
  }
}

export async function decideStockRequestAction(input: unknown) {
  try {
    const context = await requirePermission("inventory:stock:adjust");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital associated with account." };
    }

    const parsed = stockRequestDecisionSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: "Invalid stock request decision." };
    }

    if (parsed.data.decision === "rejected" && !parsed.data.rejectReason?.trim()) {
      return { ok: false as const, error: "Rejection reason is required." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("stock_requests")
      .update({
        status: parsed.data.decision,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
        reject_reason: parsed.data.rejectReason ?? null,
      })
      .eq("id", parsed.data.requestId)
      .eq("hospital_id", context.hospitalId);

    if (error) {
      return { ok: false as const, error: "Could not update stock request." };
    }

    revalidatePath("/app/inventory");
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "You do not have permission to decide stock requests." };
  }
}

export async function createStockCountAction(input: unknown) {
  try {
    const context = await requirePermission("inventory:stock:adjust");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital associated with account." };
    }

    const parsed = stockCountCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid stock count." };
    }

    const countNo = `SC-${Date.now().toString(36).toUpperCase()}`;
    const supabase = await createSupabaseServerClient();
    const { data: countRow, error: countError } = await supabase
      .from("stock_counts")
      .insert({
        hospital_id: context.hospitalId,
        count_no: countNo,
        counted_by: context.userId,
        notes: parsed.data.notes ?? null,
      })
      .select("id")
      .single();

    if (countError || !countRow) {
      return { ok: false as const, error: "Could not create stock count." };
    }

    const { error: lineError } = await supabase.from("stock_count_lines").insert({
      hospital_id: context.hospitalId,
      count_id: countRow.id,
      item_id: parsed.data.itemId,
      system_qty: parsed.data.systemQty,
      counted_qty: parsed.data.countedQty,
      reason: parsed.data.reason ?? null,
    });

    if (lineError) {
      return { ok: false as const, error: "Could not record stock count line." };
    }

    revalidatePath("/app/inventory");
    return { ok: true as const, countNo };
  } catch {
    return { ok: false as const, error: "You do not have permission to record stock counts." };
  }
}
