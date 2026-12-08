export type RadiologyStatus = "ordered" | "in_progress" | "completed" | "cancelled";

export type RadiologyPriority = "routine" | "urgent" | "stat";

export type RadiologyOrder = {
  id: string;
  patientId: string;
  patientName: string;
  patientMrn: string;
  orderedBy: string;
  providerName: string;
  status: RadiologyStatus;
  priority: RadiologyPriority;
  examId: string | null;
  examName: string;
  modality: string;
  bodyPart: string;
  prepInstructions: string | null;
  clinicalNote: string;
  report: string | null;
  reportFindings: string | null;
  reportImpression: string | null;
  reportVersion: number;
  reportFinalizedAt: string | null;
  scheduledAt: string | null;
  patientPrepared: boolean;
  performedBy: string | null;
  performedByName: string | null;
  performedAt: string | null;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type RadiologyStats = {
  total: number;
  ordered: number;
  inProgress: number;
  completed: number;
};

export type RadiologySnapshot = {
  orders: RadiologyOrder[];
  stats: RadiologyStats;
  canCreate: boolean;
  canUpdate: boolean;
  canVerify: boolean;
  canPrint: boolean;
  canUpload: boolean;
  canManageCatalog: boolean;
};

export type RadiologySnapshotResult =
  | ({ ok: true } & RadiologySnapshot)
  | { ok: false; error: string };

export type RadiologyPatient = {
  id: string;
  name: string;
  mrn: string;
};

export type ImagingExamUi = {
  id: string;
  code: string;
  name: string;
  modality: string;
  bodyPart: string | null;
  prepInstructions: string | null;
  priceMinor: number;
  currency: string;
  isActive: boolean;
};

export type RadiologyAttachmentUi = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};
