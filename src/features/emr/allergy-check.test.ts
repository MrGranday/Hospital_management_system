import { describe, expect, it } from "vitest";

import { findAllergyConflicts } from "./allergy-check";

const allergies = [
  { id: "a1", allergen: "Penicillin" },
  { id: "a2", allergen: "Peanut" },
];

describe("findAllergyConflicts", () => {
  it("matches the medication name", () => {
    const conflicts = findAllergyConflicts(allergies, [{ medicationName: "Penicillin V" }]);
    expect(conflicts.map((allergy) => allergy.id)).toEqual(["a1"]);
  });

  it("matches the generic name", () => {
    const conflicts = findAllergyConflicts(allergies, [
      { medicationName: "Augmentin", genericName: "Amoxicillin + Clavulanate" },
      { medicationName: "Epinephrine auto-injector", genericName: "Peanut extract" },
    ]);
    expect(conflicts.map((allergy) => allergy.id)).toEqual(["a2"]);
  });

  it("returns no conflicts for unrelated medications", () => {
    const conflicts = findAllergyConflicts(allergies, [{ medicationName: "Paracetamol" }]);
    expect(conflicts).toEqual([]);
  });

  it("ignores blank allergen rows", () => {
    const conflicts = findAllergyConflicts([{ id: "a3", allergen: "  " }], [{ medicationName: "Anything" }]);
    expect(conflicts).toEqual([]);
  });
});
