export type PartialFillRequest = {
  id: string;
  medicineId: string;
  quantity: number;
};

export type PartialFillDecision = {
  id: string;
  originalQuantity: number;
  newQuantity: number | null;
};

export function allocatePartialFill(
  items: readonly PartialFillRequest[],
  availableByItem: Readonly<Record<string, number>>,
): PartialFillDecision[] {
  const remaining: Record<string, number> = {};
  for (const [itemId, quantity] of Object.entries(availableByItem)) {
    remaining[itemId] = Math.max(0, Math.floor(quantity));
  }

  return items.map((item) => {
    const available = Math.max(0, remaining[item.medicineId] ?? 0);
    const take = Math.min(Math.max(0, Math.floor(item.quantity)), available);
    remaining[item.medicineId] = available - take;
    return {
      id: item.id,
      originalQuantity: item.quantity,
      newQuantity: take > 0 ? take : null,
    };
  });
}
