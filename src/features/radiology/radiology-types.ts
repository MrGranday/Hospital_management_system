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
  examName: string;
  modality: string;
  bodyPart: string;
  clinicalNote: string;
  report: string | null;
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
};

export type RadiologySnapshotResult =
  | ({ ok: true } & RadiologySnapshot)
  | { ok: false; error: string };

export type RadiologyPatient = {
  id: string;
  name: string;
  mrn: string;
};
