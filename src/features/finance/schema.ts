import { z } from "zod";

export const EXPENSE_PAYMENT_METHODS = ["cash", "card", "transfer", "cheque", "other"] as const;
export const EXPENSE_STATUSES = ["pending", "paid", "overdue", "void"] as const;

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

export const expenseCreateSchema = z.object({
  category: z.string().trim().min(1, "Enter an expense category.").max(100, "Use 100 characters or fewer."),
  description: z.string().trim().min(1, "Enter a description.").max(500, "Use 500 characters or fewer."),
  amountMinor: z.coerce.number().int().min(1, "Amount must be greater than zero."),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code.").default("AFN"),
  vendor: optionalText(200, "Use 200 characters or fewer."),
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS),
  expenseDate: z.string().date("Choose a valid expense date."),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
});

export type ExpenseCreateInput = z.infer<typeof expenseCreateSchema>;
