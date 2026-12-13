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
  walkInCustomerId: string | null;
  customerPhone: string | null;
  paymentMethod: string | null;
  totalMinor: number;
  currency: string;
  itemCount: number;
  invoiceId: string | null;
  invoiceNo: string | null;
  invoiceStatus: string | null;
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

export type DoctorPrintProfileUi = {
  id: string;
  hospitalId: string;
  userId: string;
  nameEn: string;
  namePs: string | null;
  namePr: string | null;
  specialtyEn: string | null;
  specialtyPs: string | null;
  specialtyPr: string | null;
  qualificationsEn: string | null;
  qualificationsPs: string | null;
  qualificationsPr: string | null;
  phone: string | null;
  licenseNumber: string | null;
  signatureUrl: string | null;
  stampUrl: string | null;
  defaultTemplateId: string | null;
  showDiagnosis: boolean;
  showAllergies: boolean;
  showVitals: boolean;
  showNotes: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PrescriptionTemplateUi = {
  id: string;
  hospitalId: string;
  name: string;
  description: string | null;
  templateType: "standard_a4" | "compact_a5" | "detailed_a4" | "plain_letterhead";
  logoUrl: string | null;
  hospitalNameEn: string;
  hospitalNamePs: string | null;
  hospitalNamePr: string | null;
  addressEn: string | null;
  addressPs: string | null;
  addressPr: string | null;
  phone: string | null;
  email: string | null;
  registrationNumber: string | null;
  footerTextEn: string | null;
  footerTextPs: string | null;
  footerTextPr: string | null;
  showDoctorSignature: boolean;
  showDoctorStamp: boolean;
  showQr: boolean;
  fontFamily: string;
  rtlSupport: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PrescriptionItemUi = {
  id: string;
  prescriptionId: string;
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string | null;
  quantity: number | null;
  refills: number;
  instructions: string | null;
  itemId: string | null;
  medicineId: string | null;
  doseAmount: number | null;
  doseUnit: string | null;
  route: string | null;
  frequencyCode: string | null;
  frequencyText: string | null;
  timing: string | null;
  isPrn: boolean;
  prnReason: string | null;
  startDate: string | null;
  endDate: string | null;
  refillsAllowed: number;
  refillsUsed: number;
  substitutionAllowed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PrescriptionUi = {
  id: string;
  hospitalId: string;
  patientId: string;
  visitId: string | null;
  providerId: string;
  status: string;
  prescribedAt: string;
  validUntil: string | null;
  notes: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  version: number;
  substitutionAllowed: boolean;
  signedAt: string | null;
  preparedAt: string | null;
  preparedBy: string | null;
  printCount: number;
  lastPrintedAt: string | null;
  signedBy: string | null;
  prescriptionItems: PrescriptionItemUi[];
};
