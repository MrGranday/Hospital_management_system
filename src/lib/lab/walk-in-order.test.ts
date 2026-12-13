import { describe, expect, it } from "vitest";

import {
  validateWalkInOrderInput,
  walkInSearchSchema,
} from "./walk-in-order";

const TEST_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_TEST_ID = "22222222-2222-4222-8222-222222222222";
const CUSTOMER_ID = "33333333-3333-4333-8333-333333333333";

describe("walk-in lab order validation", () => {
  it("accepts a new customer with a name, phone and tests", () => {
    const result = validateWalkInOrderInput({
      fullName: "  Amina Yusuf  ",
      phone: " 0700000000 ",
      priority: "routine",
      testIds: [TEST_ID],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.fullName).toBe("Amina Yusuf");
      expect(result.data.phone).toBe("0700000000");
    }
  });

  it("requires a name and phone when no customer is selected", () => {
    const result = validateWalkInOrderInput({
      priority: "urgent",
      testIds: [TEST_ID],
    });

    expect(result).toEqual({
      ok: false,
      error: "Enter the walk-in customer's name and phone, or select an existing customer.",
    });
  });

  it("accepts an existing customer without name and phone fields", () => {
    const result = validateWalkInOrderInput({
      customerId: CUSTOMER_ID,
      priority: "stat",
      testIds: [TEST_ID, OTHER_TEST_ID],
    });

    expect(result.ok).toBe(true);
  });

  it("requires at least one test", () => {
    const result = validateWalkInOrderInput({
      customerId: CUSTOMER_ID,
      priority: "routine",
      testIds: [],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("Add at least one test.");
  });

  it("rejects duplicate tests", () => {
    const result = validateWalkInOrderInput({
      customerId: CUSTOMER_ID,
      priority: "routine",
      testIds: [TEST_ID, TEST_ID],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("Do not add the same test twice.");
  });

  it("rejects malformed identifiers", () => {
    const result = validateWalkInOrderInput({
      customerId: "not-a-uuid",
      priority: "routine",
      testIds: ["not-a-uuid"],
    });

    expect(result.ok).toBe(false);
  });
});

describe("walk-in customer search validation", () => {
  it("trims the query and accepts an empty search", () => {
    expect(walkInSearchSchema.parse({ query: "  Amina  " }).query).toBe("Amina");
    expect(walkInSearchSchema.parse({}).query).toBeUndefined();
  });

  it("rejects overly long searches", () => {
    expect(walkInSearchSchema.safeParse({ query: "x".repeat(101) }).success).toBe(false);
  });
});
