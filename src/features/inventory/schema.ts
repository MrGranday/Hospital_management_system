import { z } from "zod";

export const STOCK_MOVEMENT_VALUES = [
  "out",
  "adjustment",
  "expired",
  "damaged",
] as const;

export const STOCK_LOCATION_TYPE_VALUES = [
  "ward",
  "pharmacy",
  "warehouse",
  "clinic",
] as const;

export const SUPPLIER_PAYMENT_TERMS = ["net15", "net30", "net60", "cod"] as const;

function optionalText(max: number, message: string) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      const trimmed = typeof value === "string" ? value.trim() : "";
      return trimmed === "" ? null : trimmed;
    })
    .refine((value) => value === null || value.length <= max, { message })
    .optional();
}

export const inventoryItemCreateSchema = z.object({
  sku: z.string().trim().max(50, "Use 50 characters or fewer.").optional().default(""),
  name: z.string().trim().min(1, "Enter an item name.").max(200, "Use 200 characters or fewer."),
  category: optionalText(100, "Use 100 characters or fewer."),
  unit: z.string().trim().min(1, "Enter a unit.").max(20, "Use 20 characters or fewer."),
  reorderLevel: z.coerce.number().int().min(0, "Reorder level cannot be negative."),
  description: optionalText(1000, "Use 1000 characters or fewer."),
});

export type InventoryItemCreateInput = z.infer<typeof inventoryItemCreateSchema>;

export const stockLocationCreateSchema = z.object({
  name: z.string().trim().min(1, "Enter a location name.").max(200, "Use 200 characters or fewer."),
  type: z.enum(STOCK_LOCATION_TYPE_VALUES),
});

export type StockLocationCreateInput = z.infer<typeof stockLocationCreateSchema>;

export const inventoryStockReceiveSchema = z.object({
  itemId: z.string().uuid("Select a valid item."),
  batchNo: z.string().trim().min(1, "Enter a batch number.").max(50, "Use 50 characters or fewer."),
  expiryDate: z.string().date(),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
  costPriceMinor: z.coerce.number().int().min(0, "Cost cannot be negative."),
  salePriceMinor: z.coerce.number().int().min(0, "Sale price cannot be negative."),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code.").default("AFN"),
  locationId: z.string().uuid("Choose a location."),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
});

export type InventoryStockReceiveInput = z.infer<typeof inventoryStockReceiveSchema>;

export const inventoryMovementSchema = z.object({
  itemId: z.string().uuid("Select a valid item."),
  batchId: z.string().uuid("Select a valid batch."),
  locationId: z.string().uuid("Choose a location."),
  movementType: z.enum(STOCK_MOVEMENT_VALUES),
  quantity: z.coerce
    .number()
    .int()
    .refine((value) => value !== 0, { message: "Quantity cannot be zero." }),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
});

export type InventoryMovementInput = z.infer<typeof inventoryMovementSchema>;

export const inventoryTransferSchema = z
  .object({
    itemId: z.string().uuid("Select a valid item."),
    batchId: z.string().uuid("Select a valid batch."),
    fromLocationId: z.string().uuid("Choose a source location."),
    toLocationId: z.string().uuid("Choose a destination location."),
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
    notes: optionalText(1000, "Use 1000 characters or fewer."),
  })
  .refine((value) => value.fromLocationId !== value.toLocationId, {
    message: "Choose two different locations.",
    path: ["toLocationId"],
  });

export type InventoryTransferInput = z.infer<typeof inventoryTransferSchema>;

export const inventorySupplierCreateSchema = z.object({
  name: z.string().trim().min(1, "Enter a supplier name.").max(200, "Use 200 characters or fewer."),
  contactName: optionalText(200, "Use 200 characters or fewer."),
  contactEmail: z
    .union([z.literal(""), z.string().email("Enter a valid email address.")])
    .optional(),
  contactPhone: optionalText(50, "Use 50 characters or fewer."),
  address: optionalText(500, "Use 500 characters or fewer."),
  paymentTerms: z.enum(SUPPLIER_PAYMENT_TERMS).default("net30"),
  isActive: z.boolean().default(true),
});

export type InventorySupplierCreateInput = z.infer<typeof inventorySupplierCreateSchema>;

export const inventorySupplierUpdateSchema = inventorySupplierCreateSchema.extend({
  id: z.string().uuid("Unknown supplier."),
  version: z.coerce.number().int().min(1, "Unknown supplier version."),
});

export type InventorySupplierUpdateInput = z.infer<typeof inventorySupplierUpdateSchema>;

export const purchaseOrderLineSchema = z.object({
  itemId: z.string().uuid().nullish(),
  description: z
    .string()
    .trim()
    .min(1, "Enter a description.")
    .max(500, "Use 500 characters or fewer."),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
  unitPriceMinor: z.coerce.number().int().min(0, "Unit price cannot be negative."),
});

export type PurchaseOrderLineInput = z.infer<typeof purchaseOrderLineSchema>;

export const purchaseOrderCreateSchema = z.object({
  supplierId: z.string().uuid("Select a valid supplier."),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
  lines: z.array(purchaseOrderLineSchema).min(1, "Add at least one line."),
});

export type PurchaseOrderCreateInput = z.infer<typeof purchaseOrderCreateSchema>;

export const purchaseReceiptLineSchema = z.object({
  poLineId: z.string().uuid("Select a purchase order line."),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
  batchNo: z.string().trim().min(1, "Enter a batch number.").max(50, "Use 50 characters or fewer."),
  expiryDate: z.string().date(),
  unitCostMinor: z.coerce.number().int().min(0, "Unit cost cannot be negative."),
});

export type PurchaseReceiptLineInput = z.infer<typeof purchaseReceiptLineSchema>;

export const purchaseReceiptSchema = z.object({
  purchaseOrderId: z.string().uuid("Select a valid purchase order."),
  locationId: z.string().uuid().nullish(),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
  lines: z.array(purchaseReceiptLineSchema).min(1, "Add at least one receipt line."),
});

export type PurchaseReceiptInput = z.infer<typeof purchaseReceiptSchema>;

export const purchaseReturnLineSchema = z.object({
  poLineId: z.string().uuid().nullish(),
  itemId: z.string().uuid("Select a valid item."),
  batchId: z.string().uuid("Select a valid batch."),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
  unitCostMinor: z.coerce.number().int().min(0, "Unit cost cannot be negative."),
});

export type PurchaseReturnLineInput = z.infer<typeof purchaseReturnLineSchema>;

export const purchaseReturnCreateSchema = z.object({
  purchaseOrderId: z.string().uuid("Select a valid purchase order."),
  goodsReceiptId: z.string().uuid().nullish(),
  reason: z.string().trim().min(1, "Enter a reason.").max(500, "Use 500 characters or fewer."),
  lines: z.array(purchaseReturnLineSchema).min(1, "Add at least one return line."),
});

export type PurchaseReturnCreateInput = z.infer<typeof purchaseReturnCreateSchema>;
