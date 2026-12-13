import { z } from "zod";

export const PAYMENT_METHOD_VALUES = ["cash", "card", "other"] as const;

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

const optionalUuid = z
  .union([z.string().uuid("Select a valid record."), z.literal(""), z.null(), z.undefined()])
  .transform((value) => (value ? value : null))
  .optional();

export const pharmacyItemCreateSchema = z.object({
  sku: z.string().trim().min(1, "Enter a SKU.").max(50, "Use 50 characters or fewer."),
  name: z.string().trim().min(1, "Enter a medicine name.").max(200, "Use 200 characters or fewer."),
  genericName: optionalText(200, "Use 200 characters or fewer."),
  strength: optionalText(80, "Use 80 characters or fewer."),
  dosageForm: optionalText(80, "Use 80 characters or fewer."),
  category: optionalText(100, "Use 100 characters or fewer."),
  unit: z.string().trim().min(1, "Enter a unit.").max(20, "Use 20 characters or fewer.").default("piece"),
  reorderLevel: z.coerce.number().int().min(0, "Reorder level cannot be negative.").default(0),
  requiresPrescription: z.boolean().default(false),
  isControlled: z.boolean().default(false),
});

export type PharmacyItemCreateInput = z.infer<typeof pharmacyItemCreateSchema>;

export const pharmacyStockReceiveSchema = z.object({
  itemId: z.string().uuid("Select a medicine."),
  batchNo: z.string().trim().min(1, "Enter a batch number.").max(50, "Use 50 characters or fewer."),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid expiry date."),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least one."),
  costPriceMinor: z.coerce.number().int().min(0, "Cost cannot be negative."),
  salePriceMinor: z.coerce.number().int().min(0, "Price cannot be negative."),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code."),
  notes: optionalText(500, "Use 500 characters or fewer."),
});

export type PharmacyStockReceiveInput = z.infer<typeof pharmacyStockReceiveSchema>;

export const pharmacyPrepareSchema = z.object({
  prescriptionId: z.string().uuid("Select a prescription."),
});

export type PharmacyPrepareInput = z.infer<typeof pharmacyPrepareSchema>;

export const pharmacyDispenseSchema = z.object({
  prescriptionItemId: z.string().uuid("Select a prescription item."),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least one.").optional(),
  itemId: optionalUuid,
  substitutionReason: optionalText(300, "Use 300 characters or fewer."),
  releaseUnpaid: z.boolean().optional(),
  releaseReason: optionalText(300, "Use 300 characters or fewer."),
});

export type PharmacyDispenseInput = z.infer<typeof pharmacyDispenseSchema>;

export const pharmacySaleLineSchema = z.object({
  itemId: z.string().uuid("Select a medicine."),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least one."),
});

export type PharmacySaleLineInput = z.infer<typeof pharmacySaleLineSchema>;

export const pharmacySaleSchema = z
  .object({
    items: z.array(pharmacySaleLineSchema).min(1, "Add at least one medicine."),
    patientId: optionalUuid,
    walkInCustomerId: optionalUuid,
    customerName: optionalText(120, "Use 120 characters or fewer."),
    customerPhone: optionalText(40, "Use 40 characters or fewer."),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
    discountMinor: z.coerce.number().int().min(0, "Discount cannot be negative.").default(0),
    notes: optionalText(500, "Use 500 characters or fewer."),
  })
  .superRefine((value, context) => {
    if (value.patientId && value.walkInCustomerId) {
      context.addIssue({
        code: "custom",
        path: ["walkInCustomerId"],
        message: "Choose a registered patient or a walk-in customer, not both.",
      });
    }

    if (value.patientId) {
      if (!value.paymentMethod) {
        context.addIssue({
          code: "custom",
          path: ["paymentMethod"],
          message: "Select a payment method.",
        });
      }
      return;
    }

    if (!value.walkInCustomerId && !value.customerName) {
      context.addIssue({
        code: "custom",
        path: ["customerName"],
        message: "Enter the walk-in customer name.",
      });
    }

    if (value.paymentMethod) {
      context.addIssue({
        code: "custom",
        path: ["paymentMethod"],
        message: "Walk-in sales are paid at the cashier.",
      });
    }

    if (value.discountMinor > 0) {
      context.addIssue({
        code: "custom",
        path: ["discountMinor"],
        message: "Apply discounts at the cashier.",
      });
    }
  });

export type PharmacySaleInput = z.infer<typeof pharmacySaleSchema>;

export const pharmacyWalkInCustomerSearchSchema = z.object({
  query: optionalText(120, "Use 120 characters or fewer."),
});

export type PharmacyWalkInCustomerSearchInput = z.infer<typeof pharmacyWalkInCustomerSearchSchema>;
