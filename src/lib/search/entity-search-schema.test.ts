import { describe, expect, it } from "vitest";

import {
  entitySearchQuerySchema,
  maskPhoneLastFour,
  sanitizeSearchTerm,
} from "./entity-search-schema";

describe("entity search schema & helpers", () => {
  it("requires at least 2 characters and bounds limit", () => {
    expect(entitySearchQuerySchema.safeParse({ query: "a" }).success).toBe(false);
    expect(entitySearchQuerySchema.safeParse({ query: "al" }).success).toBe(true);
    expect(entitySearchQuerySchema.safeParse({ query: "alice", limit: 100 }).success).toBe(false);
  });

  it("masks phone numbers to last 4 digits", () => {
    expect(maskPhoneLastFour("+971 50 123 4821")).toBe("****4821");
    expect(maskPhoneLastFour(null)).toBe("No phone");
    expect(maskPhoneLastFour("12")).toBe("****");
  });

  it("strips PostgREST filter delimiters from search input", () => {
    expect(sanitizeSearchTerm("alice,id.eq.1()")).toBe("alice id.eq.1");
    expect(sanitizeSearchTerm("  MRN-001*  ")).toBe("MRN-001");
  });
});
