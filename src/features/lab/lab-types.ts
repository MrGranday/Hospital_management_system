export type LabOrderStatus =
  | "pending"
  | "sample-collected"
  | "in-progress"
  | "completed"
  | "verified"
  | "cancelled";

export type LabPriority = "routine" | "urgent" | "stat";

export type LabFlag = "normal" | "high" | "low" | "critical" | "abnormal" | "unknown";

export type LabOrderTestUi = {
  id: string;
  labTestId: string | null;
  name: string;
  code: string | null;
  status: string;
  resultValue: string | null;
  resultUnit: string | null;
  referenceRange: string | null;
  isAbnormal: boolean;
  flag: LabFlag | null;
  flagOverrideReason: string | null;
  verified: boolean;
  verifiedAt: string | null;
  enteredAt: string | null;
  acknowledgedAt: string | null;
};

export type LabSpecimenUi = {
  id: string;
  number: string;
  sampleType: string;
  status: "pending" | "collected" | "received" | "accepted" | "rejected";
  collectedAt: string | null;
  receivedAt: string | null;
  rejectionReason: string | null;
  recollectionRequested: boolean;
};

export type LabOrderUi = {
  id: string;
  number: string;
  patientId: string | null;
  patientName: string;
  mrn: string;
  isWalkIn: boolean;
  customerPhone: string | null;
  orderedBy: string;
  orderedAt: string;
  collectedAt: string | null;
  completedAt: string | null;
  type: "pathology" | "radiology";
  tests: LabOrderTestUi[];
  specimens: LabSpecimenUi[];
  status: LabOrderStatus;
  priority: LabPriority;
  resultReady: boolean;
  version: number;
};

export type LabTestUi = {
  id: string;
  code: string;
  name: string;
  category: string;
  sampleType: string;
  unit: string | null;
  priceMinor: number;
  currency: string;
  referenceLow: number | null;
  referenceHigh: number | null;
  referenceText: string | null;
  criticalLow: number | null;
  criticalHigh: number | null;
  isActive: boolean;
};

export type LabInboxItemUi = {
  itemId: string;
  orderId: string;
  orderNumber: string;
  patientId: string;
  patientName: string;
  mrn: string;
  testName: string;
  resultValue: string;
  resultUnit: string | null;
  referenceRange: string | null;
  flag: LabFlag | null;
  verifiedAt: string | null;
  priority: LabPriority;
};
