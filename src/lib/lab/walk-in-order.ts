import { z } from "zod";

export const walkInOrderInputSchema = z
  .object({
    customerId: z.string().uuid("Select a valid walk-in customer.").optional(),
    fullName: z
      .string()
      .trim()
      .min(1, "Enter the walk-in customer's name.")
      .max(200, "Use 200 characters or fewer.")
      .optional(),
    phone: z
      .string()
      .trim()
      .min(1, "Enter the walk-in customer's phone number.")
      .max(40, "Use 40 characters or fewer.")
      .optional(),
    customerNotes: z
      .string()
      .trim()
      .max(500, "Use 500 characters or fewer.")
      .optional(),
    providerId: z.string().uuid("Select a valid provider.").optional(),
    priority: z.enum(["routine", "urgent", "stat"]),
    notes: z.string().trim().max(1000, "Use 1000 characters or fewer.").optional(),
    testIds: z
      .array(z.string().uuid("Select a valid test."))
      .min(1, "Add at least one test.")
      .max(50, "Add 50 tests or fewer.")
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Do not add the same test twice.",
      }),
  })
  .superRefine((value, ctx) => {
    if (!value.customerId && (!value.fullName || !value.phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fullName"],
        message:
          "Enter the walk-in customer's name and phone, or select an existing customer.",
      });
    }
  });

export type WalkInOrderInput = z.infer<typeof walkInOrderInputSchema>;

export const walkInSearchSchema = z.object({
  query: z.string().trim().max(100, "Use 100 characters or fewer.").optional(),
});

export function validateWalkInOrderInput(input: unknown) {
  const parsed = walkInOrderInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check the walk-in order details.",
    };
  }
  return { ok: true as const, data: parsed.data };
}
