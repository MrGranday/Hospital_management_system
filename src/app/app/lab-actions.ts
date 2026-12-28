"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  createWalkInLabOrder,
  saveLabResult,
  saveLabTestCatalogItem,
} from "@/server/hospital/lab";

export async function createWalkInLabOrderAction(input: {
  name: string;
  age: number;
  sex: "male" | "female";
  testIds: string[];
}) {
  const schema = z.object({
    name: z.string().trim().min(2, "Enter customer name."),
    age: z.coerce.number().int().min(0).max(150),
    sex: z.enum(["male", "female"]),
    testIds: z.array(z.string().uuid()).min(1, "Select at least one test."),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid order." };
  }

  const res = await createWalkInLabOrder(parsed.data);
  if (res.ok) {
    revalidatePath("/app/lab");
    revalidatePath("/app/cashier");
  }
  return res;
}

export async function saveLabResultAction(orderId: string, itemId: string, resultText: string) {
  const res = await saveLabResult({ orderId, itemId, resultText });
  if (res.ok) {
    revalidatePath("/app/lab");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function addLabTestAction(formData: FormData) {
  const schema = z.object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2),
    category: z.enum(["lab", "radiology"]),
    priceMinor: z.coerce.number().int().min(0),
    unit: z.string().trim().default(""),
    normalRange: z.string().trim().default(""),
  });
  const rawId = formData.get("id");
  const parsed = schema.safeParse({
    id: typeof rawId === "string" && rawId.length > 0 ? rawId : undefined,
    name: formData.get("name"),
    category: formData.get("category") || "lab",
    priceMinor: formData.get("priceMinor"),
    unit: formData.get("unit") ?? "",
    normalRange: formData.get("normalRange") ?? "",
  });
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid test." };
  }
  const res = await saveLabTestCatalogItem(parsed.data);
  if (res.ok) revalidatePath("/app/lab");
  return res;
}
