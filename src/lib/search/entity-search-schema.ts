import { z } from "zod";

export const entitySearchQuerySchema = z.object({
  query: z.string().trim().min(2, "Enter at least 2 characters").max(80),
  limit: z.number().int().min(1).max(25).default(15),
});

export type EntityOption = {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
};

export function maskPhoneLastFour(phone: string | null | undefined): string {
  if (!phone) return "No phone";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `****${digits.slice(-4)}`;
}

export function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[,()%*\\]/g, " ").trim();
}
