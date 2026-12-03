import { describe, expect, it } from "vitest";

import {
  inventoryItemCreateSchema,
  inventoryMovementSchema,
  inventoryStockReceiveSchema,
  inventorySupplierCreateSchema,
  inventoryTransferSchema,
  purchaseOrderCreateSchema,
  purchaseReceiptSchema,
  purchaseReturnCreateSchema,
} from "@/features/inventory/schema";

const itemId = "11111111-1111-4111-8111-111111111111";
const batchId = "22222222-2222-4222-8222-222222222222";
const locationId = "33333333-3333-4333-8333-333333333333";
const supplierId = "44444444-4444-4444-8444-444444444444";
const poLineId = "55555555-5555-4555-8555-555555555555";

describe("inventoryItemCreateSchema", () => {
  it("normalizes optional item fields", () => {
    const parsed = inventoryItemCreateSchema.parse({
      name: "  Surgical gloves ",
      category: "  Consumables ",
      unit: " box ",
      reorderLevel: "12",
      description: "",
    });

    expect(parsed.name).toBe("Surgical gloves");
    expect(parsed.category).toBe("Consumables");
    expect(parsed.reorderLevel).toBe(12);
    expect(parsed.description).toBeNull();
  });

  it("rejects a negative reorder level", () => {
    const result = inventoryItemCreateSchema.safeParse({
      name: "Gauze",
      unit: "pack",
      reorderLevel: -2,
    });

    expect(result.success).toBe(false);
  });
});

describe("inventoryStockReceiveSchema", () => {
  it("accepts a valid receipt", () => {
    const parsed = inventoryStockReceiveSchema.parse({
      itemId,
      batchNo: "BATCH-1",
      expiryDate: "2028-01-31",
      quantity: "20",
      costPriceMinor: "500",
      salePriceMinor: "800",
      currency: "afn",
      locationId,
      notes: " Main store ",
    });

    expect(parsed.quantity).toBe(20);
    expect(parsed.currency).toBe("AFN");
    expect(parsed.locationId).toBe(locationId);
    expect(parsed.notes).toBe("Main store");
  });

  it("rejects zero quantity", () => {
    const result = inventoryStockReceiveSchema.safeParse({
      itemId,
      batchNo: "BATCH-1",
      expiryDate: "2028-01-31",
      quantity: 0,
      costPriceMinor: 0,
      salePriceMinor: 0,
      currency: "AFN",
    });

    expect(result.success).toBe(false);
  });
});

describe("inventoryMovementSchema", () => {
  it("accepts a negative adjustment", () => {
    const parsed = inventoryMovementSchema.parse({
      itemId,
      batchId,
      locationId,
      movementType: "adjustment",
      quantity: "-4",
      notes: "Damaged during count",
    });

    expect(parsed.quantity).toBe(-4);
    expect(parsed.locationId).toBe(locationId);
  });

  it("rejects a zero movement", () => {
    const result = inventoryMovementSchema.safeParse({
      itemId,
      batchId,
      movementType: "out",
      quantity: 0,
    });

    expect(result.success).toBe(false);
  });
});

describe("inventoryTransferSchema", () => {
  it("requires two different locations", () => {
    const result = inventoryTransferSchema.safeParse({
      itemId,
      batchId,
      fromLocationId: locationId,
      toLocationId: locationId,
      quantity: 3,
    });

    expect(result.success).toBe(false);
  });
});

describe("inventorySupplierCreateSchema", () => {
  it("accepts a supplier with an empty email", () => {
    const parsed = inventorySupplierCreateSchema.parse({
      name: "  Kabul Medical Supply ",
      contactName: "  Ahmad ",
      contactEmail: "",
      paymentTerms: "net15",
      isActive: true,
    });

    expect(parsed.name).toBe("Kabul Medical Supply");
    expect(parsed.contactEmail).toBe("");
    expect(parsed.paymentTerms).toBe("net15");
  });
});

describe("purchaseOrderCreateSchema", () => {
  it("accepts a supplier with one linked item", () => {
    const parsed = purchaseOrderCreateSchema.parse({
      supplierId,
      notes: " Urgent ",
      lines: [
        {
          itemId,
          description: "Surgical gloves",
          quantity: "10",
          unitPriceMinor: "250",
        },
      ],
    });

    expect(parsed.lines[0]?.quantity).toBe(10);
    expect(parsed.notes).toBe("Urgent");
  });

  it("requires at least one line", () => {
    const result = purchaseOrderCreateSchema.safeParse({
      supplierId,
      lines: [],
    });

    expect(result.success).toBe(false);
  });
});

describe("purchaseReceiptSchema", () => {
  it("accepts a batch receipt line", () => {
    const parsed = purchaseReceiptSchema.parse({
      purchaseOrderId: "66666666-6666-4666-8666-666666666666",
      locationId,
      lines: [
        {
          poLineId,
          quantity: "5",
          batchNo: "GLV-01",
          expiryDate: "2028-12-31",
          unitCostMinor: "250",
        },
      ],
    });

    expect(parsed.lines[0]?.quantity).toBe(5);
    expect(parsed.lines[0]?.batchNo).toBe("GLV-01");
  });
});

describe("purchaseReturnCreateSchema", () => {
  it("accepts a return with a reason", () => {
    const parsed = purchaseReturnCreateSchema.parse({
      purchaseOrderId: "66666666-6666-4666-8666-666666666666",
      reason: "Damaged on arrival",
      lines: [
        {
          poLineId,
          itemId,
          batchId,
          quantity: "2",
          unitCostMinor: "250",
        },
      ],
    });

    expect(parsed.lines[0]?.quantity).toBe(2);
    expect(parsed.reason).toBe("Damaged on arrival");
  });
});
