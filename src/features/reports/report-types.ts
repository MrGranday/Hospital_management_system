export type ReportSeriesPoint = {
  key: string;
  label: string;
  primary: number;
  secondary: number;
};

export type ReportCountSlice = {
  key: string;
  label: string;
  count: number;
};

export type ReportMoneySlice = {
  key: string;
  label: string;
  amountMinor: number;
  count: number;
};

export type ReportProviderLoad = {
  id: string;
  name: string;
  visits: number;
  completed: number;
};

export type ReportWardOccupancy = {
  id: string;
  name: string;
  total: number;
  occupied: number;
};

export type ReportStats = {
  totalPatients: number;
  newPatientsMonth: number;
  appointmentsToday: number;
  appointmentsMonth: number;
  completedVisitsMonth: number;
  revenueMonthMinor: number;
  expensesMonthMinor: number;
  outstandingMinor: number;
  bedTotal: number;
  bedOccupied: number;
  bedOccupancyPct: number;
  avgWaitMinutes: number;
  avgStayDays: number;
  emergencyActive: number;
  labPending: number;
  imagingPending: number;
  headcount: number;
  presentToday: number;
  onLeaveToday: number;
  pendingLeave: number;
  attendanceRate: number;
};

export type ReportWorkforce = {
  headcount: number;
  activeStaff: number;
  presentToday: number;
  onLeaveToday: number;
  pendingLeave: number;
  attendanceRate: number;
};

export type ReportCapabilities = {
  canClinical: boolean;
  canOperational: boolean;
  canFinancial: boolean;
  canWorkforce: boolean;
  canExport: boolean;
  canPrint: boolean;
};

export type ReportSnapshot = {
  currency: string;
  generatedAt: string;
  stats: ReportStats;
  registrationTrend: ReportSeriesPoint[];
  revenueTrend: ReportSeriesPoint[];
  appointmentStatuses: ReportCountSlice[];
  providerLoad: ReportProviderLoad[];
  topDiagnoses: ReportCountSlice[];
  ageGroups: ReportCountSlice[];
  bedOccupancy: ReportWardOccupancy[];
  admissionTrend: ReportSeriesPoint[];
  triageLevels: ReportCountSlice[];
  expenseCategories: ReportMoneySlice[];
  arAging: ReportMoneySlice[];
  paymentMethods: ReportMoneySlice[];
  workforce: ReportWorkforce;
  capabilities: ReportCapabilities;
};

export type ReportSnapshotResult =
  | { ok: true; snapshot: ReportSnapshot }
  | { ok: false; error: string };
