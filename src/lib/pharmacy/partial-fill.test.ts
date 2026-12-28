import { describe, expect, it } from "vitest";

import { allocatePartialFill } from "@/lib/pharmacy/partial-fill";

describe("allocatePartialFill", () => {
  it("keeps full quantities when stock is sufficient", () => {
    const result = allocatePartialFill(
      [
        { id: "a", medicineId: "m1", quantity: 5 },
        { id: "b", medicineId: "m2", quantity: 2 },
      ],
      { m1: 10, m2: 2 },
    );
    expect(result).toEqual([
      { id: "a", originalQuantity: 5, newQuantity: 5 },
      { id: "b", originalQuantity: 2, newQuantity: 2 },
    ]);
  });

  it("reduces to available stock and cancels when zero", () => {
    const result = allocatePartialFill(
      [
        { id: "a", medicineId: "m1", quantity: 5 },
        { id: "b", medicineId: "m2", quantity: 3 },
        { id: "c", medicineId: "m3", quantity: 1 },
      ],
      { m1: 2, m2: 0 },
    );
    expect(result).toEqual([
      { id: "a", originalQuantity: 5, newQuantity: 2 },
      { id: "b", originalQuantity: 3, newQuantity: null },
      { id: "c", originalQuantity: 1, newQuantity: null },
    ]);
  });

  it("allocates stock sequentially across duplicate medicine lines", () => {
    const result = allocatePartialFill(
      [
        { id: "a", medicineId: "m1", quantity: 4 },
        { id: "b", medicineId: "m1", quantity: 4 },
      ],
      { m1: 6 },
    );
    expect(result).toEqual([
      { id: "a", originalQuantity: 4, newQuantity: 4 },
      { id: "b", originalQuantity: 4, newQuantity: 2 },
    ]);
  });

  it("ignores negative or fractional availability safely", () => {
    const result = allocatePartialFill(
      [{ id: "a", medicineId: "m1", quantity: 3 }],
      { m1: -5 },
    );
    expect(result).toEqual([{ id: "a", originalQuantity: 3, newQuantity: null }]);
  });
});
