export type PharmacyItem = {
  id: string;
  medicineId: string | null;
  sku: string;
  name: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  category: string;
  unit: string;
  isActive: boolean;
  requiresPrescription: boolean;
  isControlled: boolean;
  reorderLevel: number;
  stock: number;
  nearestExpiry: string | null;
  expiringSoon: boolean;
  salePriceMinor: number;
  costPriceMinor: number;
  currency: string;
};

export type PharmacyPaymentStatus = "unpaid" | "partly_paid" | "paid";

export type PharmacyPrescriptionItem = {
  id: string;
  prescriptionId: string;
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  quantity: number;
  dispensedQuantity: number;
  instructions: string;
  itemId: string | null;
  medicineId: string | null;
  unitPriceMinor: number;
  prepared: boolean;
  paymentStatus: PharmacyPaymentStatus;
};

export type PharmacyPrescription = {
  id: string;
  patientId: string;
  patientName: string;
  patientMrn: string;
  providerName: string;
  status: string;
  prescribedAt: string;
  paymentStatus: PharmacyPaymentStatus;
  prepared: boolean;
  substitutionAllowed: boolean;
  items: PharmacyPrescriptionItem[];
};

export type PharmacySale = {
  id: string;
  receiptNo: string;
  customerName: string;
  patientId: string | null;
  paymentMethod: string;
  totalMinor: number;
  currency: string;
  itemCount: number;
  createdAt: string;
};

export type PharmacySupplier = {
  id: string;
  code: string;
  name: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  isActive: boolean;
};

export type PharmacyPatient = {
  id: string;
  name: string;
  mrn: string;
};

export type PharmacyStats = {
  totalUnits: number;
  inventoryValueMinor: number;
  lowStock: number;
  expiringSoon: number;
  pendingPrescriptions: number;
  salesTodayMinor: number;
  transactionsToday: number;
};

export type PharmacySnapshot = {
  items: PharmacyItem[];
  prescriptions: PharmacyPrescription[];
  sales: PharmacySale[];
  suppliers: PharmacySupplier[];
  stats: PharmacyStats;
  currency: string;
  canCreateItem: boolean;
  canReceiveStock: boolean;
  canDispense: boolean;
  canSell: boolean;
  canReadSuppliers: boolean;
  canReleaseUnpaid: boolean;
};

export type PharmacySnapshotResult =
  | ({ ok: true } & PharmacySnapshot)
  | { ok: false; error: string };
