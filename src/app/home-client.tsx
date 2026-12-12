"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";

import { AppShell } from "@/components/shared/AppShell";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
import { moduleLoaders, prefetchPermittedTabsIdle } from "@/lib/prefetch/module-prefetch";
import { permissionSatisfied } from "@/lib/permissions/catalog";
import { toLoginUsername } from "@/lib/auth/identifier";
import { useAppStore, type PageKey } from "@/store/app-store";
import { useRealPatients } from "@/features/patients/use-real-patients";
import type { DashboardOverview } from "@/server/dashboard/overview";
import type { Role } from "@/types/domain";

const Dashboard = dynamic(moduleLoaders.dashboard, {
  loading: () => <ModuleSkeleton kind="dashboard" />,
});
const Patients = dynamic(moduleLoaders.patients, {
  loading: () => <ModuleSkeleton kind="patients" />,
});
const OPD = dynamic(moduleLoaders.opd, {
  loading: () => <ModuleSkeleton kind="opd" />,
});
const Billing = dynamic(moduleLoaders.billing, {
  loading: () => <ModuleSkeleton kind="billing" />,
});
const Cashier = dynamic(moduleLoaders.cashier, {
  loading: () => <ModuleSkeleton kind="billing" />,
});
const Services = dynamic(moduleLoaders.services, {
  loading: () => <ModuleSkeleton kind="billing" />,
});
const Pharmacy = dynamic(moduleLoaders.pharmacy, {
  loading: () => <ModuleSkeleton kind="pharmacy" />,
});
const Lab = dynamic(moduleLoaders.lab, {
  loading: () => <ModuleSkeleton kind="lab" />,
});
const Inventory = dynamic(moduleLoaders.inventory, {
  loading: () => <ModuleSkeleton kind="inventory" />,
});
const Appointments = dynamic(moduleLoaders.appointments, {
  loading: () => <ModuleSkeleton kind="appointments" />,
});
const Emergency = dynamic(moduleLoaders.emergency, {
  loading: () => <ModuleSkeleton kind="emergency" />,
});
const IPD = dynamic(moduleLoaders.ipd, {
  loading: () => <ModuleSkeleton kind="ipd" />,
});
const EMR = dynamic(moduleLoaders.emr, {
  loading: () => <ModuleSkeleton kind="emr" />,
});
const Nursing = dynamic(moduleLoaders.nursing, {
  loading: () => <ModuleSkeleton kind="nursing" />,
});
const Radiology = dynamic(moduleLoaders.radiology, {
  loading: () => <ModuleSkeleton kind="radiology" />,
});
const Finance = dynamic(moduleLoaders.finance, {
  loading: () => <ModuleSkeleton kind="finance" />,
});
const HR = dynamic(moduleLoaders.hr, {
  loading: () => <ModuleSkeleton kind="hr" />,
});
const Reports = dynamic(moduleLoaders.reports, {
  loading: () => <ModuleSkeleton kind="reports" />,
});
const Settings = dynamic(moduleLoaders.settings, {
  loading: () => <ModuleSkeleton kind="settings" />,
});
const ActivityLog = dynamic(moduleLoaders["activity-log"], {
  loading: () => <ModuleSkeleton kind="activity-log" />,
});
const Roles = dynamic(moduleLoaders.roles, {
  loading: () => <ModuleSkeleton kind="staff" />,
});
const StaffAccounts = dynamic(moduleLoaders.staff, {
  loading: () => <ModuleSkeleton kind="staff" />,
});

const LEGACY_ROLE: Record<string, Role> = {
  super_admin: "super_admin",
  hospital_admin: "admin",
  doctor: "doctor",
  nurse: "nurse",
  receptionist: "receptionist",
  cashier: "accountant",
  pharmacist: "pharmacist",
  lab_technician: "lab_tech",
  radiology_technician: "radiologist",
  inventory_manager: "inventory_manager",
  accountant: "accountant",
  hr_manager: "admin",
  auditor: "admin",
};

const ROLE_DISPLAY: Record<string, string> = {
  hospital_admin: "Hospital Administrator",
  doctor: "Doctor",
  nurse: "Nurse",
  receptionist: "Receptionist",
  cashier: "Cashier",
  pharmacist: "Pharmacist",
  lab_technician: "Lab Technician",
  radiology_technician: "Radiology Technician",
  inventory_manager: "Inventory Manager",
  accountant: "Finance Manager",
  hr_manager: "HR Manager",
  auditor: "Auditor",
};

function roleLabelFromKey(key: string): string {
  return (
    ROLE_DISPLAY[key] ??
    key
      .split(/[_-]/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

export type HomeSession = {
  id: string;
  name: string;
  username: string;
  role: string;
  modules: string[];
  permissions: string[];
  currency: string;
  taxRate: number;
};

export default function HomeClient({
  session,
  initialPage,
  canReadPatients,
  dashboard,
}: {
  session: HomeSession;
  initialPage: PageKey;
  canReadPatients: boolean;
  dashboard: DashboardOverview | null;
}) {
  const setSessionUser = useAppStore((state) => state.setSessionUser);
  const setCurrency = useAppStore((state) => state.setCurrency);
  const setTaxRate = useAppStore((state) => state.setTaxRate);
  const storePage = useAppStore((state) => state.currentPage);
  const pageInitialized = useAppStore((state) => state.pageInitialized);
  useRealPatients(canReadPatients);

  useEffect(() => {
    setSessionUser({
      id: session.id,
      name: session.name,
      role: LEGACY_ROLE[session.role] ?? "receptionist",
      roleLabel: roleLabelFromKey(session.role),
      email: session.username ? toLoginUsername(session.username) : "",
    });
    setCurrency(session.currency);
    setTaxRate(session.taxRate);
  }, [session, setSessionUser, setCurrency, setTaxRate]);

  useEffect(() => {
    const candidates: Array<{ page: PageKey; perm?: string; mod?: string }> = [
      { page: "patients", perm: "reception:patient:read", mod: "reception" },
      { page: "appointments", perm: "reception:appointment:read", mod: "reception" },
      { page: "opd", perm: "opd:visit:read", mod: "opd" },
      { page: "lab", perm: "lab:order:read", mod: "lab" },
      { page: "billing", perm: "finance:invoice:read", mod: "finance" },
      { page: "cashier", perm: "finance:payment:create", mod: "finance" },
      { page: "services", perm: "finance:invoice:read", mod: "finance" },
      { page: "pharmacy", perm: "pharmacy:prescription:read", mod: "pharmacy" },
      { page: "finance", perm: "finance:report:read", mod: "finance" },
      { page: "hr", perm: "hr:staff:read", mod: "hr" },
    ];
    const permitted = candidates
      .filter(
        (c) =>
          (!c.perm || permissionSatisfied(session.permissions, c.perm)) &&
          (!c.mod || session.modules.includes(c.mod)),
      )
      .map((c) => c.page);
    prefetchPermittedTabsIdle(permitted);
  }, [session.modules, session.permissions]);

  const currentPage = pageInitialized ? storePage : initialPage;

  return (
    <AppShell enabledModules={session.modules} permissions={session.permissions}>
      <PageRouter
        page={currentPage}
        dashboard={dashboard}
        currentUserId={session.id}
        canManageRoles={permissionSatisfied(session.permissions, "roles:manage")}
        canCreateStaff={permissionSatisfied(session.permissions, "users:create")}
        canManageStaff={permissionSatisfied(session.permissions, "users:manage")}
        canCreateClinicalDocument={permissionSatisfied(
          session.permissions,
          "opd:certificate:create",
        )}
        canPrintClinicalDocument={permissionSatisfied(
          session.permissions,
          "opd:certificate:print",
        )}
        canAddDiagnosis={permissionSatisfied(
          session.permissions,
          "opd:diagnosis:create",
        )}
        canAddProblem={permissionSatisfied(
          session.permissions,
          "opd:diagnosis:create",
        )}
        canAddAllergy={permissionSatisfied(
          session.permissions,
          "reception:allergy:create",
        )}
        canUpdateAllergy={permissionSatisfied(
          session.permissions,
          "reception:allergy:update",
        )}
        canReviewLabResults={permissionSatisfied(
          session.permissions,
          "lab:order:read",
        )}
      />
    </AppShell>
  );
}

function PageRouter({
  page,
  dashboard,
  currentUserId,
  canManageRoles,
  canCreateStaff,
  canManageStaff,
  canCreateClinicalDocument,
  canPrintClinicalDocument,
  canAddDiagnosis,
  canAddProblem,
  canAddAllergy,
  canUpdateAllergy,
  canReviewLabResults,
}: {
  page: PageKey;
  dashboard: DashboardOverview | null;
  currentUserId: string;
  canManageRoles: boolean;
  canCreateStaff: boolean;
  canManageStaff: boolean;
  canCreateClinicalDocument: boolean;
  canPrintClinicalDocument: boolean;
  canAddDiagnosis: boolean;
  canAddProblem: boolean;
  canAddAllergy: boolean;
  canUpdateAllergy: boolean;
  canReviewLabResults: boolean;
}) {
  switch (page) {
    case "dashboard":
      return <Dashboard data={dashboard} />;
    case "patients":
      return <Patients />;
    case "opd":
      return (
        <OPD
          canCreateDocument={canCreateClinicalDocument}
          canPrintDocument={canPrintClinicalDocument}
        />
      );
    case "appointments":
      return <Appointments />;
    case "billing":
      return <Billing />;
    case "cashier":
      return <Cashier />;
    case "services":
      return <Services />;
    case "pharmacy":
      return <Pharmacy />;
    case "lab":
      return <Lab />;
    case "inventory":
      return <Inventory />;
    case "emergency":
      return <Emergency />;
    case "ipd":
      return <IPD />;
    case "emr":
      return (
        <EMR
          canAddDiagnosis={canAddDiagnosis}
          canAddProblem={canAddProblem}
          canAddAllergy={canAddAllergy}
          canUpdateAllergy={canUpdateAllergy}
          canReviewLabResults={canReviewLabResults}
        />
      );
    case "nursing":
      return <Nursing />;
    case "radiology":
      return <Radiology />;
    case "finance":
      return <Finance />;
    case "hr":
      return <HR />;
    case "reports":
      return <Reports />;
    case "purchases":
      return <Inventory />;
    case "suppliers":
      return <Inventory />;
    case "activity-log":
      return <ActivityLog />;
    case "roles":
      return <Roles canManage={canManageRoles} />;
    case "staff":
      return (
        <StaffAccounts
          currentUserId={currentUserId}
          canCreate={canCreateStaff}
          canManage={canManageStaff}
        />
      );
    case "settings":
      return <Settings />;
    default:
      return <Dashboard data={dashboard} />;
  }
}
