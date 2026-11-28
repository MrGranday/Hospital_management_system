export type RoleSummary = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isTemplate: boolean;
  permissionKeys: string[];
};

export type PermissionOption = {
  key: string;
  label: string;
  module: string;
  moduleLabel: string;
};

export type RoleCatalog = {
  roles: RoleSummary[];
  templates: RoleSummary[];
  permissions: PermissionOption[];
  permissionLabels: Record<string, string>;
  modules: Array<{ key: string; label: string }>;
};
