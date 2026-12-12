export type PatientChart = {
  patient: {
    id: string;
    mrn: string;
    name: string;
    sex: "male" | "female" | "other";
    dateOfBirth: string | null;
    age: number;
    phone: string | null;
    bloodGroup: string | null;
    registeredOn: string;
  };
  allergies: Array<{
    id: string;
    allergen: string;
    reaction: string | null;
    severity: "mild" | "moderate" | "severe" | null;
    isActive: boolean;
  }>;
  problems: Array<{
    id: string;
    condition: string;
    icdCode: string | null;
    isActive: boolean;
    onsetDate: string | null;
  }>;
  diagnoses: Array<{
    id: string;
    icdCode: string;
    description: string;
    isPrimary: boolean;
    isChronic: boolean;
    diagnosedAt: string;
    visitId: string | null;
  }>;
  prescriptions: Array<{
    id: string;
    status: "active" | "completed" | "cancelled" | "discontinued";
    prescribedAt: string;
    validUntil: string | null;
    notes: string | null;
    items: Array<{
      id: string;
      medicationName: string;
      dosage: string;
      frequency: string;
      duration: string | null;
      quantity: number | null;
      instructions: string | null;
    }>;
  }>;
  visits: Array<{
    id: string;
    status: "waiting" | "vitals" | "consultation" | "completed" | "cancelled";
    createdAt: string;
    startedAt: string | null;
    completedAt: string | null;
    chiefComplaint: string | null;
    notes: string | null;
  }>;
  notes: Array<{
    id: string;
    visitId: string;
    noteType: "consultation" | "progress" | "discharge" | "procedure";
    title: string;
    content: string;
    isConfidential: boolean;
    createdAt: string;
  }>;
  pendingLabResults: Array<{
    id: string;
    orderId: string;
    orderNumber: string;
    testName: string;
    resultValue: string;
    resultUnit: string | null;
    referenceRange: string | null;
    flag: "normal" | "high" | "low" | "critical" | "abnormal" | "unknown" | null;
    verifiedAt: string | null;
    priority: "routine" | "urgent" | "stat";
  }>;
  vitals: Array<{
    id: string;
    recordedAt: string;
    temperatureC: number | null;
    heartRate: number | null;
    respiratoryRate: number | null;
    bloodPressureSystolic: number | null;
    bloodPressureDiastolic: number | null;
    oxygenSaturation: number | null;
    painScore: number | null;
    weightKg: number | null;
    heightCm: number | null;
    bmi: number | null;
    notes: string | null;
  }>;
};

export type PatientChartResult =
  | { ok: true; chart: PatientChart }
  | { ok: false; error: string };
