export type SettingsUser = {
  userId: string;
  name: string;
  username: string | null;
  roleKey: string | null;
  roleName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
};

export type SettingsRole = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  userCount: number;
  permissionCount: number;
};

export type SettingsModule = {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  isDeferred: boolean;
};

export type SettingsHospital = {
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  country: string | null;
  timezone: string;
  currency: string;
  status: string;
  taxRate: number;
  createdAt: string;
};

export type NotificationPreferences = {
  criticalPatientAlerts: boolean;
  lowStockWarnings: boolean;
  newAppointments: boolean;
  paymentReceipts: boolean;
  labResultsReady: boolean;
  staffScheduleChanges: boolean;
};

export type SettingsSecurity = {
  roleKey: string;
  roleName: string;
  mfaRequired: boolean;
  mfaEnrolled: boolean;
  verifiedFactors: number;
  permissionCount: number;
  mustChangePassword: boolean;
};

export type SettingsSystem = {
  version: string;
  moduleCount: number;
  enabledModuleCount: number;
  userCount: number;
  roleCount: number;
  modules: SettingsModule[];
};

export type SettingsCapabilities = {
  canUpdate: boolean;
};

export type SettingsSnapshot = {
  hospital: SettingsHospital;
  users: SettingsUser[];
  roles: SettingsRole[];
  notifications: NotificationPreferences;
  security: SettingsSecurity;
  system: SettingsSystem;
  capabilities: SettingsCapabilities;
};

export type SettingsSnapshotResult =
  | { ok: true; snapshot: SettingsSnapshot }
  | { ok: false; error: string };
