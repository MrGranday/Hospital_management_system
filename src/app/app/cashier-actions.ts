"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  applyAdminDiscount,
  checkoutVisit,
  collectPayment,
  getCashierData,
  requestRefund,
  reviewRefund,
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
    revalidatePath("/app/finance");
    revalidatePath("/app/dashboard");
  }
  return res;
}

export async function requestRefundAction(formData: FormData) {
  const schema = z.object({
    invoiceId: z.string().uuid(),
    amountMinor: z.coerce.number().int().positive("Enter a positive refund amount."),
    reason: z.string().trim().min(3, "Refund reason is required.").max(500),
  });
  const parsed = schema.safeParse({
    invoiceId: formData.get("invoiceId"),
    amountMinor: formData.get("amountMinor"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid refund." };
  }

  const res = await requestRefund(parsed.data);
  if (res.ok) {
    revalidatePath("/app/cashier");
    revalidatePath("/app/finance");
  }
  return res;
}

export async function reviewRefundAction(formData: FormData) {
  const schema = z.object({
    refundId: z.string().uuid(),
    decision: z.enum(["approved", "rejected"]),
  });
  const parsed = schema.safeParse({
    refundId: formData.get("refundId"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid refund decision." };
  }

  const res = await reviewRefund(parsed.data);
  if (res.ok) {
    revalidatePath("/app/cashier");
    revalidatePath("/app/finance");
    revalidatePath("/app/dashboard");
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
