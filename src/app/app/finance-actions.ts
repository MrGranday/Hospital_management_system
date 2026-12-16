"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/server/auth/require-permission";
import { getFinanceReport } from "@/server/hospital/finance";
import { createSupabaseServerClient } from "@/server/supabase/server";

export async function loadFinanceReportAction(fromDate: string, toDate: string) {
  return getFinanceReport(fromDate, toDate);
}

export async function recordExpenseAction(formData: FormData) {
  const ctx = await requirePermission("expenses:create");
  if (!ctx.hospitalId) return { ok: false as const, error: "Hospital context missing." };

  const schema = z.object({
    categoryId: z.string().uuid("Select an expense category."),
    amountMinor: z.coerce.number().int().positive("Enter positive amount."),
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: z.string().trim().max(300).default(""),
  });
  const parsed = schema.safeParse({
    categoryId: formData.get("categoryId"),
    amountMinor: formData.get("amountMinor"),
    expenseDate: formData.get("expenseDate") || new Date().toISOString().slice(0, 10),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid expense." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("expenses").insert({
    hospital_id: ctx.hospitalId,
    category_id: parsed.data.categoryId,
    amount_minor: parsed.data.amountMinor,
    spent_on: parsed.data.expenseDate,
    description: parsed.data.note || "Expense",
    created_by: ctx.userId,
  });

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/app/finance");
  return { ok: true as const };
}
