export const FIXED_ROLES = [
  "super_admin",
  "hospital_admin",
  "receptionist",
  "doctor",
  "cashier",
  "pharmacist",
  "lab_technician",
  "ward_staff",
  "finance_manager",
] as const;

export type FixedRole = (typeof FIXED_ROLES)[number];

export const HOSPITAL_ROLES = [
  "hospital_admin",
  "receptionist",
  "doctor",
  "cashier",
  "pharmacist",
  "lab_technician",
  "ward_staff",
  "finance_manager",
] as const;

export type HospitalRole = (typeof HOSPITAL_ROLES)[number];

export const ROLE_LABELS: Record<FixedRole, string> = {
  super_admin: "Super Admin",
  hospital_admin: "Hospital Admin",
  receptionist: "Receptionist",
  doctor: "Doctor",
  cashier: "Cashier",
  pharmacist: "Pharmacist",
  lab_technician: "Lab Technician",
  ward_staff: "Ward Staff",
  finance_manager: "Finance Manager",
};

export function isFixedRole(value: string): value is FixedRole {
  return (FIXED_ROLES as readonly string[]).includes(value);
}

export function isHospitalRole(value: string): value is HospitalRole {
  return (HOSPITAL_ROLES as readonly string[]).includes(value);
}

export type AppPage =
  | "dashboard"
  | "patients"
  | "appointments"
  | "opd"
  | "cashier"
  | "pharmacy"
  | "lab"
  | "ipd"
  | "finance"
  | "settings"
  | "staff"
  | "activity-log";

export type AppNavItem = {
  page: AppPage;
  label: string;
  href: string;
};

export function getAllowedPagesForRole(role: string, hasIpd: boolean): AppPage[] {
  if (role === "hospital_admin") {
    const allPages: AppPage[] = [
      "dashboard",
      "patients",
      "appointments",
      "opd",
      "cashier",
      "pharmacy",
      "lab",
      "ipd",
      "finance",
      "settings",
      "staff",
      "activity-log",
    ];
    return allPages.filter((page) => page !== "ipd" || hasIpd);
  }
  return getNavForRole(role, hasIpd).map((item) => item.page);
}

export function getNavForRole(role: string, hasIpd: boolean): AppNavItem[] {
  switch (role) {
    case "hospital_admin": {
      const items: AppNavItem[] = [
        { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
        { page: "patients", label: "Patients", href: "/app/patients" },
        { page: "appointments", label: "Appointments", href: "/app/appointments" },
        { page: "opd", label: "Doctor OPD", href: "/app/opd" },
        { page: "cashier", label: "Cashier", href: "/app/cashier" },
        { page: "pharmacy", label: "Pharmacy", href: "/app/pharmacy" },
        { page: "lab", label: "Lab & Radiology", href: "/app/lab" },
        ...(hasIpd
          ? [{ page: "ipd" as const, label: "Wards & Beds", href: "/app/ipd" }]
          : []),
        { page: "finance", label: "Finance", href: "/app/finance" },
        { page: "settings", label: "Hospital Setup", href: "/app/settings" },
        { page: "staff", label: "Staff", href: "/app/staff" },
        { page: "activity-log", label: "Activity Log", href: "/app/activity-log" },
      ];
      return items;
    }
    case "receptionist":
      return [
        { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
        { page: "patients", label: "Patients", href: "/app/patients" },
        { page: "appointments", label: "Appointments", href: "/app/appointments" },
      ];
    case "doctor":
      return [
        { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
        { page: "opd", label: "Doctor OPD", href: "/app/opd" },
      ];
    case "cashier":
      return [
        { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
        { page: "cashier", label: "Cashier", href: "/app/cashier" },
      ];
    case "pharmacist":
      return [
        { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
        { page: "pharmacy", label: "Pharmacy", href: "/app/pharmacy" },
      ];
    case "lab_technician":
      return [
        { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
        { page: "lab", label: "Lab & Radiology", href: "/app/lab" },
      ];
    case "ward_staff":
      return hasIpd
        ? [
            { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
            { page: "ipd", label: "Bed Board", href: "/app/ipd" },
          ]
        : [{ page: "dashboard", label: "Dashboard", href: "/app/dashboard" }];
    case "finance_manager":
      return [
        { page: "dashboard", label: "Dashboard", href: "/app/dashboard" },
        { page: "finance", label: "Finance", href: "/app/finance" },
      ];
    default:
      return [{ page: "dashboard", label: "Dashboard", href: "/app/dashboard" }];
  }
}
