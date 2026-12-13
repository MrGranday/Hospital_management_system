import { describe, expect, it } from "vitest";

import {
  pharmacyDispenseSchema,
  pharmacyItemCreateSchema,
  pharmacySaleSchema,
  pharmacyStockReceiveSchema,
  pharmacyWalkInCustomerSearchSchema,
} from "@/features/pharmacy/schema";

const itemId = "11111111-1111-4111-8111-111111111111";
const prescriptionItemId = "22222222-2222-4222-8222-222222222222";
const patientId = "33333333-3333-4333-8333-333333333333";

describe("pharmacyItemCreateSchema", () => {
  it("normalizes optional catalog fields", () => {
    const parsed = pharmacyItemCreateSchema.parse({
      sku: "  MED-001 ",
      name: "  Paracetamol ",
      genericName: " Acetaminophen ",
      strength: "",
      dosageForm: " Tablet ",
      category: "Analgesic",
      unit: "tablet",
      reorderLevel: "50",
      requiresPrescription: false,
      isControlled: false,
    });

    expect(parsed.sku).toBe("MED-001");
    expect(parsed.genericName).toBe("Acetaminophen");
    expect(parsed.strength).toBeNull();
    expect(parsed.reorderLevel).toBe(50);
  });

  it("rejects a negative reorder level", () => {
    const result = pharmacyItemCreateSchema.safeParse({
      sku: "MED-002",
      name: "Ibuprofen",
      unit: "tablet",
      reorderLevel: -1,
      requiresPrescription: false,
      isControlled: false,
    });

    expect(result.success).toBe(false);
  });
});

describe("pharmacyStockReceiveSchema", () => {
  it("accepts a valid stock receipt", () => {
    const parsed = pharmacyStockReceiveSchema.parse({
      itemId,
      batchNo: "B-2026-01",
      expiryDate: "2027-06-30",
      quantity: "120",
      costPriceMinor: "450",
      salePriceMinor: "700",
      currency: "afn",
      notes: "  Supplier delivery  ",
    });

    expect(parsed.quantity).toBe(120);
    expect(parsed.currency).toBe("AFN");
    expect(parsed.notes).toBe("Supplier delivery");
  });

  it("rejects an invalid expiry date", () => {
    const result = pharmacyStockReceiveSchema.safeParse({
      itemId,
      batchNo: "B-1",
      expiryDate: "30/06/2027",
      quantity: 1,
      costPriceMinor: 0,
      salePriceMinor: 0,
      currency: "AFN",
    });

    expect(result.success).toBe(false);
  });
});

describe("pharmacyDispenseSchema", () => {
  it("allows a partial dispense quantity", () => {
    const parsed = pharmacyDispenseSchema.parse({
      prescriptionItemId,
      quantity: "2",
    });

    expect(parsed.quantity).toBe(2);
  });

  it("rejects zero quantity", () => {
    const result = pharmacyDispenseSchema.safeParse({
      prescriptionItemId,
      quantity: 0,
    });

    expect(result.success).toBe(false);
  });
});

describe("pharmacySaleSchema", () => {
  it("accepts a walk-in sale with a name and no phone", () => {
    const parsed = pharmacySaleSchema.parse({
      items: [{ itemId, quantity: "3" }],
      patientId: "",
      customerName: "  Walk-in customer  ",
      customerPhone: "",
      discountMinor: "0",
      notes: "",
    });

    expect(parsed.items[0]?.quantity).toBe(3);
    expect(parsed.patientId).toBeNull();
    expect(parsed.customerName).toBe("Walk-in customer");
    expect(parsed.customerPhone).toBeNull();
    expect(parsed.paymentMethod).toBeUndefined();
    expect(parsed.notes).toBeNull();
  });

  it("accepts an existing walk-in customer without a name", () => {
    const parsed = pharmacySaleSchema.parse({
      items: [{ itemId, quantity: 1 }],
      walkInCustomerId: patientId,
      discountMinor: 0,
    });

    expect(parsed.walkInCustomerId).toBe(patientId);
  });

  it("rejects a walk-in sale without a name or customer", () => {
    const result = pharmacySaleSchema.safeParse({
      items: [{ itemId, quantity: 1 }],
      discountMinor: 0,
    });

    expect(result.success).toBe(false);
  });

  it("rejects taking payment for a walk-in sale", () => {
    const result = pharmacySaleSchema.safeParse({
      items: [{ itemId, quantity: 1 }],
      customerName: "Walk-in customer",
      paymentMethod: "cash",
      discountMinor: 0,
    });

    expect(result.success).toBe(false);
  });

  it("rejects a walk-in discount", () => {
    const result = pharmacySaleSchema.safeParse({
      items: [{ itemId, quantity: 1 }],
      customerName: "Walk-in customer",
      discountMinor: 100,
    });

    expect(result.success).toBe(false);
  });

  it("rejects both a patient and a walk-in customer", () => {
    const result = pharmacySaleSchema.safeParse({
      items: [{ itemId, quantity: 1 }],
      patientId,
      walkInCustomerId: "44444444-4444-4444-8444-444444444444",
      paymentMethod: "cash",
      discountMinor: 0,
    });

    expect(result.success).toBe(false);
  });

  it("accepts a patient-linked card sale", () => {
    const parsed = pharmacySaleSchema.parse({
      items: [{ itemId, quantity: 1 }],
      patientId,
      paymentMethod: "card",
      discountMinor: 0,
    });

    expect(parsed.patientId).toBe(patientId);
  });

  it("rejects a patient sale without a payment method", () => {
    const result = pharmacySaleSchema.safeParse({
      items: [{ itemId, quantity: 1 }],
      patientId,
      discountMinor: 0,
    });

    expect(result.success).toBe(false);
  });

  it("rejects an empty cart", () => {
    const result = pharmacySaleSchema.safeParse({
      items: [],
      paymentMethod: "cash",
      discountMinor: 0,
    });

    expect(result.success).toBe(false);
  });

  it("rejects an unknown payment method", () => {
    const result = pharmacySaleSchema.safeParse({
      items: [{ itemId, quantity: 1 }],
      paymentMethod: "cheque",
      discountMinor: 0,
    });

    expect(result.success).toBe(false);
  });
});

describe("pharmacyWalkInCustomerSearchSchema", () => {
  it("trims a search term", () => {
    const parsed = pharmacyWalkInCustomerSearchSchema.parse({ query: "  Amina  " });

    expect(parsed.query).toBe("Amina");
  });

  it("treats a blank search as empty", () => {
    const parsed = pharmacyWalkInCustomerSearchSchema.parse({ query: "   " });

    expect(parsed.query).toBeNull();
  });
});
