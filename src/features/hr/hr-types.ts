export type HrStaff = {
  id: string;
  userId: string;
  name: string;
  username: string | null;
  employeeId: string;
  jobTitle: string;
  departmentId: string | null;
  departmentName: string;
  employmentType: string;
  hireDate: string;
  salaryAnnualMinor: number | null;
  currency: string;
  isActive: boolean;
};

export type HrDepartment = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  staffCount: number;
};

export type HrAttendance = {
  id: string;
  staffId: string;
  staffName: string;
  attendanceDate: string;
  clockIn: string | null;
  clockOut: string | null;
  status: string;
};

export type HrShift = {
  id: string;
  staffId: string;
  staffName: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  status: string;
};

export type HrLeave = {
  id: string;
  staffId: string;
  staffName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  status: string;
  reason: string;
  createdAt: string;
};

export type HrAttendancePoint = {
  date: string;
  label: string;
  present: number;
  absent: number;
  leave: number;
};

export type HrDepartmentSlice = {
  department: string;
  staff: number;
};

export type HrStats = {
  totalStaff: number;
  activeStaff: number;
  presentToday: number;
  onLeaveToday: number;
  pendingLeave: number;
  scheduledShifts: number;
  monthlyPayrollMinor: number;
};

export type HrCapabilities = {
  canCreate: boolean;
  canUpdate: boolean;
  canRead: boolean;
};

export type HrProfileOption = {
  userId: string;
  name: string;
  username: string | null;
};

export type HrSnapshot = {
  currency: string;
  staff: HrStaff[];
  departments: HrDepartment[];
  attendance: HrAttendance[];
  shifts: HrShift[];
  leaveRequests: HrLeave[];
  attendanceTrend: HrAttendancePoint[];
  departmentBreakdown: HrDepartmentSlice[];
  unlinkedProfiles: HrProfileOption[];
  stats: HrStats;
  capabilities: HrCapabilities;
};

export type HrSnapshotResult =
  | { ok: true; snapshot: HrSnapshot }
  | { ok: false; error: string };
