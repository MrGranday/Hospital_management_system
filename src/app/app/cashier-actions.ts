"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  applyAdminDiscount,
  checkoutVisit,
  collectPayment,
  getCashierData,
} from "@/server/hospital/cashier";

export async function searchCashierAction(query: string) {
  return getCashierData(query);
}

export async function collectPaymentAction(formData: FormData) {
  const schema = z.object({
    invoiceId: z.string().uuid(),
    amountMinor: z.coerce.number().int().positive("Enter a positive amount."),
  });
  const parsed = schema.safeParse({
    invoiceId: formData.get("invoiceId"),
    amountMinor: formData.get("amountMinor"),
  });
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid payment." };
  }

  const res = await collectPayment(parsed.data);
  if (res.ok) {
    revalidatePath("/app/cashier");
    revalidatePath("/app/opd");
    revalidatePath("/app/lab");
    revalidatePath("/app/pharmacy");
    revalidatePath("/app/finance");
  }
  return res;
}

export async function applyDiscountAction(formData: FormData) {
  const schema = z.object({
    invoiceId: z.string().uuid(),
    discountMinor: z.coerce.number().int().positive(),
    reason: z.string().trim().min(2, "Reason is required."),
  });
  const parsed = schema.safeParse({
    invoiceId: formData.get("invoiceId"),
    discountMinor: formData.get("discountMinor"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid discount." };
  }

  const res = await applyAdminDiscount(parsed.data);
  if (res.ok) {
    revalidatePath("/app/cashier");
  }
  return res;
}

export async function checkoutVisitAction(visitId: string, unpaidReason?: string) {
  const res = await checkoutVisit({ visitId, unpaidReason });
  if (res.ok) {
    revalidatePath("/app/cashier");
    revalidatePath("/app/opd");
  }
  return res;
}
