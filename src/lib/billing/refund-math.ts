export type InvoiceStatus = "unpaid" | "partial" | "paid" | "cancelled";

export type RefundApprovalPatch = {
  paid_minor: number;
  status: InvoiceStatus;
  cancel_reason?: string;
  cancelled_at?: string;
  cancelled_by?: string;
};

export function calculateInvoiceStatus(
  totalMinor: number,
  discountMinor: number,
  paidMinor: number,
): Exclude<InvoiceStatus, "cancelled"> {
  const netMinor = Math.max(0, totalMinor - discountMinor);
  if (netMinor === 0) return "paid";
  if (paidMinor <= 0) return "unpaid";
  if (paidMinor >= netMinor) return "paid";
  return "partial";
}

export function availableRefundMinor(paidMinor: number, pendingRefundMinor: number): number {
  return Math.max(0, paidMinor - Math.max(0, pendingRefundMinor));
}

export function buildRefundApprovalPatch(input: {
  totalMinor: number;
  discountMinor: number;
  paidMinor: number;
  amountMinor: number;
  reason: string;
  approverId: string;
  approvedAtIso: string;
}): { ok: true; patch: RefundApprovalPatch } | { ok: false; error: string } {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    return { ok: false, error: "Refund amount must be a positive whole number." };
  }
  if (input.paidMinor <= 0) {
    return { ok: false, error: "This bill has no collected money to refund." };
  }
  if (input.amountMinor > input.paidMinor) {
    return {
      ok: false,
      error: `Refund exceeds collected amount (${input.paidMinor} AFN).`,
    };
  }

  const newPaidMinor = input.paidMinor - input.amountMinor;
  if (newPaidMinor === 0) {
    const reason = input.reason.trim() || "Refund approved";
    return {
      ok: true,
      patch: {
        paid_minor: 0,
        status: "cancelled",
        cancel_reason: `Refunded: ${reason}`,
        cancelled_at: input.approvedAtIso,
        cancelled_by: input.approverId,
      },
    };
  }

  return {
    ok: true,
    patch: {
      paid_minor: newPaidMinor,
      status: calculateInvoiceStatus(input.totalMinor, input.discountMinor, newPaidMinor),
    },
  };
}
