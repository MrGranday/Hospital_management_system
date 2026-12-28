import { describe, expect, it } from "vitest";
import { sanitizeSearchQuery } from "@/lib/search/sanitize-search-query";

describe("sanitizeSearchQuery", () => {
  it("keeps normal names, phones, and MRNs", () => {
    expect(sanitizeSearchQuery("  Ahmad Wali 0700123456 P-1001 ")).toBe(
      "Ahmad Wali 0700123456 P-1001",
    );
  });

  it("strips PostgREST filter delimiters and LIKE wildcards", () => {
    expect(sanitizeSearchQuery("ali,phone.ilike.%x%));drop")).toBe(
      "ali phone.ilike. x ;drop",
    );
  });

  it("limits overly long queries", () => {
    expect(sanitizeSearchQuery("a".repeat(200))).toHaveLength(80);
  });

  it("returns an empty string when only reserved characters are provided", () => {
    expect(sanitizeSearchQuery("%,()*")).toBe("");
  });
});
