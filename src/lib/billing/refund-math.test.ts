import { describe, expect, it } from "vitest";

import {
  availableRefundMinor,
  buildRefundApprovalPatch,
  calculateInvoiceStatus,
} from "./refund-math";

describe("refund math", () => {
  it("calculates invoice status from net total and paid amount", () => {
    expect(calculateInvoiceStatus(500, 0, 0)).toBe("unpaid");
    expect(calculateInvoiceStatus(500, 100, 200)).toBe("partial");
    expect(calculateInvoiceStatus(500, 100, 400)).toBe("paid");
    expect(calculateInvoiceStatus(500, 500, 0)).toBe("paid");
  });

  it("subtracts pending refunds from the refundable amount", () => {
    expect(availableRefundMinor(500, 0)).toBe(500);
    expect(availableRefundMinor(500, 200)).toBe(300);
    expect(availableRefundMinor(500, 700)).toBe(0);
  });

  it("rejects refunds larger than the collected amount", () => {
    const result = buildRefundApprovalPatch({
      totalMinor: 500,
      discountMinor: 0,
      paidMinor: 300,
      amountMinor: 400,
      reason: "Duplicate payment",
      approverId: "admin-1",
      approvedAtIso: "2026-12-27T10:00:00.000Z",
    });
    expect(result.ok).toBe(false);
  });

  it("reopens the balance after a partial refund", () => {
    const result = buildRefundApprovalPatch({
      totalMinor: 500,
      discountMinor: 0,
      paidMinor: 500,
      amountMinor: 200,
      reason: "Overcharge",
      approverId: "admin-1",
      approvedAtIso: "2026-12-27T10:00:00.000Z",
    });
    expect(result).toEqual({
      ok: true,
      patch: { paid_minor: 300, status: "partial" },
    });
  });

  it("cancels the bill after refunding everything collected", () => {
    const result = buildRefundApprovalPatch({
      totalMinor: 500,
      discountMinor: 0,
      paidMinor: 500,
      amountMinor: 500,
      reason: "Service cancelled",
      approverId: "admin-1",
      approvedAtIso: "2026-12-27T10:00:00.000Z",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.patch).toMatchObject({
        paid_minor: 0,
        status: "cancelled",
        cancel_reason: "Refunded: Service cancelled",
        cancelled_by: "admin-1",
        cancelled_at: "2026-12-27T10:00:00.000Z",
      });
    }
  });
});
