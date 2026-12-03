export type InventoryCapabilities = {
  canManageItems: boolean;
  canMoveStock: boolean;
  canReadPurchasing: boolean;
  canManagePurchasing: boolean;
  canApprovePurchasing: boolean;
  canReadInventory: boolean;
};

export type InventoryBatch = {
  id: string;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  costPriceMinor: number;
  salePriceMinor: number;
  receivedAt: string;
};

export type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  reorderLevel: number;
  stock: number;
  valueMinor: number;
  costPriceMinor: number;
  salePriceMinor: number;
  currency: string;
  lowStock: boolean;
  batches: InventoryBatch[];
};

export type InventoryLocation = {
  id: string;
  name: string;
  type: string;
};

export type InventoryMovement = {
  id: string;
  itemId: string;
  itemName: string;
  batchNo: string;
  locationName: string;
  movementType: string;
  quantity: number;
  notes: string;
  createdAt: string;
  actorName: string;
};

export type InventorySupplier = {
  id: string;
  code: string;
  name: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  paymentTerms: string;
  isActive: boolean;
  version: number;
  balanceMinor: number;
};

export type PurchaseOrderLine = {
  id: string;
  itemId: string | null;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  receivedQuantity: number;
};

export type PurchaseOrderRecord = {
  id: string;
  poNo: string;
  status: string;
  supplierId: string;
  supplierName: string;
  currency: string;
  totalMinor: number;
  notes: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  lines: PurchaseOrderLine[];
};

export type GoodsReceiptRecord = {
  id: string;
  receiptNo: string;
  purchaseOrderId: string;
  poNo: string;
  supplierName: string;
  currency: string;
  receivedAt: string;
  receivedByName: string;
  notes: string;
  lineCount: number;
};

export type PurchaseReturnLine = {
  id: string;
  itemId: string;
  itemName: string;
  batchNo: string;
  quantity: number;
  unitCostMinor: number;
  lineTotalMinor: number;
};

export type PurchaseReturnRecord = {
  id: string;
  returnNo: string;
  purchaseOrderId: string;
  poNo: string;
  supplierName: string;
  status: string;
  reason: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
  lines: PurchaseReturnLine[];
};

export type InventoryStats = {
  totalItems: number;
  stockUnits: number;
  stockValueMinor: number;
  lowStock: number;
  openPurchaseOrders: number;
  pendingReceipts: number;
  pendingReturns: number;
};

export type InventorySnapshot = {
  currency: string;
  items: InventoryItem[];
  locations: InventoryLocation[];
  movements: InventoryMovement[];
  suppliers: InventorySupplier[];
  purchaseOrders: PurchaseOrderRecord[];
  receipts: GoodsReceiptRecord[];
  returns: PurchaseReturnRecord[];
  stats: InventoryStats;
  capabilities: InventoryCapabilities;
};

export type InventorySnapshotResult =
  | { ok: true; snapshot: InventorySnapshot }
  | { ok: false; error: string };
