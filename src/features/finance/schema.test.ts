import { describe, expect, it } from "vitest";

import { expenseCreateSchema } from "@/features/finance/schema";

describe("expenseCreateSchema", () => {
  it("accepts a valid expense and normalizes currency", () => {
    const parsed = expenseCreateSchema.parse({
      category: " Utilities ",
      description: "Monthly electricity",
      amountMinor: "2500",
      currency: "afn",
      vendor: " City Power ",
      paymentMethod: "transfer",
      expenseDate: "2026-12-02",
      notes: " December bill ",
    });

    expect(parsed.category).toBe("Utilities");
    expect(parsed.amountMinor).toBe(2500);
    expect(parsed.currency).toBe("AFN");
    expect(parsed.vendor).toBe("City Power");
    expect(parsed.notes).toBe("December bill");
  });

  it("treats blank optional fields as null", () => {
    const parsed = expenseCreateSchema.parse({
      category: "Supplies",
      description: "Printer paper",
      amountMinor: 500,
      currency: "AFN",
      vendor: "",
      paymentMethod: "cash",
      expenseDate: "2026-12-02",
      notes: "",
    });

    expect(parsed.vendor).toBeNull();
    expect(parsed.notes).toBeNull();
  });

  it("rejects a zero amount", () => {
    const result = expenseCreateSchema.safeParse({
      category: "Supplies",
      description: "Printer paper",
      amountMinor: 0,
      currency: "AFN",
      paymentMethod: "cash",
      expenseDate: "2026-12-02",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an invalid payment method", () => {
    const result = expenseCreateSchema.safeParse({
      category: "Supplies",
      description: "Printer paper",
      amountMinor: 500,
      currency: "AFN",
      paymentMethod: "bitcoin",
      expenseDate: "2026-12-02",
    });

    expect(result.success).toBe(false);
  });
});
