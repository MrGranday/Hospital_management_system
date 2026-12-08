export type WardSummary = {
  id: string;
  name: string;
  wardType: string;
  isActive: boolean;
};

export type BedSummary = {
  id: string;
  wardId: string;
  wardName: string;
  bedNumber: string;
  status: "available" | "occupied" | "reserved" | "cleaning" | "maintenance";
  dailyPriceMinor: number;
  currency: string;
};

export type AdmissionSummary = {
  id: string;
  patientId: string;
  patientName: string;
  mrn: string;
  bedId: string;
  bedNumber: string;
  wardName: string;
  condition: string;
  diagnosis: string;
  expectedStayDays: number | null;
  admittedAt: string;
  notes: string | null;
  version: number;
};

export type EmergencySummary = {
  id: string;
  patientId: string;
  patientName: string;
  mrn: string;
  arrivalMode: string;
  chiefComplaint: string;
  triageLevel: number;
  status: "waiting" | "in_treatment" | "admitted" | "discharged" | "referred" | "died";
  temperatureC: number | null;
  heartRate: number | null;
  respiratoryRate: number | null;
  bloodPressureSystolic: number | null;
  bloodPressureDiastolic: number | null;
  oxygenSaturation: number | null;
  arrivedAt: string;
  notes: string | null;
  outcomeNotes: string | null;
  version: number;
};

export type NursingTaskSummary = {
  id: string;
  admissionId: string;
  patientName: string;
  mrn: string;
  bedNumber: string;
  title: string;
  taskType: string;
  status: "pending" | "completed" | "cancelled";
  dueAt: string | null;
  completedAt: string | null;
  notes: string | null;
  version: number;
};

export type InpatientVitalSummary = {
  id: string;
  admissionId: string;
  patientName: string;
  mrn: string;
  bedNumber: string;
  recordedAt: string;
  temperatureC: number | null;
  heartRate: number | null;
  respiratoryRate: number | null;
  bloodPressureSystolic: number | null;
  bloodPressureDiastolic: number | null;
  oxygenSaturation: number | null;
  weightKg: number | null;
  heightCm: number | null;
  notes: string | null;
};

export type MedicationAdministrationSummary = {
  id: string;
  admissionId: string;
  patientName: string;
  mrn: string;
  bedNumber: string;
  medicineName: string;
  dose: string;
  route: string;
  scheduledAt: string;
  status: "scheduled" | "administered" | "held" | "refused";
  administeredAt: string | null;
  notes: string | null;
  version: number;
};

export type NursingHandoverSummary = {
  id: string;
  shift: string;
  summary: string;
  pendingItems: string | null;
  createdAt: string;
};

export type InpatientSnapshot = {
  wards: WardSummary[];
  beds: BedSummary[];
  admissions: AdmissionSummary[];
  emergency: EmergencySummary[];
  tasks: NursingTaskSummary[];
  vitals: InpatientVitalSummary[];
  medications: MedicationAdministrationSummary[];
  handovers: NursingHandoverSummary[];
  stats: {
    totalBeds: number;
    availableBeds: number;
    occupiedBeds: number;
    activeAdmissions: number;
    emergencyActive: number;
    pendingTasks: number;
  };
};

export type InpatientSnapshotResult =
  | { ok: true; snapshot: InpatientSnapshot }
  | { ok: false; error: string };
