export type AllergyName = {
  allergen: string;
};

export type MedicationName = {
  medicationName: string;
  genericName?: string | null;
};

export function findAllergyConflicts<T extends AllergyName>(
  allergies: T[],
  items: MedicationName[],
): T[] {
  return allergies.filter((allergy) => {
    const allergen = allergy.allergen.trim().toLowerCase();
    if (!allergen) return false;

    return items.some((item) => {
      const names = [item.medicationName, item.genericName ?? ""].map((name) => name.trim().toLowerCase());
      return names.some((name) => name.length > 0 && (name.includes(allergen) || allergen.includes(name)));
    });
  });
}
