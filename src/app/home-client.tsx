"use client";

import { useEffect } from "react";

import { AppShell } from "@/components/shared/AppShell";
import Dashboard from "@/features/dashboard/components/Dashboard";
import Patients from "@/features/patients/components/Patients";
import OPD from "@/features/opd/components/OPD";
import Billing from "@/features/billing/components/Billing";
import Pharmacy from "@/features/pharmacy/components/Pharmacy";
import Lab from "@/features/lab/components/Lab";
import Inventory from "@/features/inventory/components/Inventory";
import Appointments from "@/features/appointments/components/Appointments";
import Emergency from "@/features/emergency/components/Emergency";
import IPD from "@/features/ipd/components/IPD";
import EMR from "@/features/emr/components/EMR";
import Nursing from "@/features/nursing/components/Nursing";
import Radiology from "@/features/radiology/components/Radiology";
import Finance from "@/features/finance/components/Finance";
import HR from "@/features/hr/components/HR";
import Reports from "@/features/reports/components/Reports";
import Settings from "@/features/settings/components/Settings";
import Purchases from "@/features/purchases/components/Purchases";
import BloodBank from "@/features/blood-bank/components/BloodBank";
import ActivityLog from "@/features/audit-log/components/ActivityLog";
import Roles from "@/features/users-roles/components/Roles";
import StaffAccounts from "@/features/users-roles/components/StaffAccounts";
import Suppliers from "@/features/suppliers/components/Suppliers";
import { toLoginUsername } from "@/lib/auth/identifier";
import { useAppStore, type PageKey } from "@/store/app-store";
import { useRealPatients } from "@/features/patients/use-real-patients";
import type { DashboardOverview } from "@/server/dashboard/overview";
import type { Role } from "@/_legacy/mock-data/data";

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
  }, [session, setSessionUser]);

  const currentPage = pageInitialized ? storePage : initialPage;

  return (
    <AppShell enabledModules={session.modules} permissions={session.permissions}>
      <PageRouter
        page={currentPage}
        dashboard={dashboard}
        currentUserId={session.id}
        canManageRoles={session.permissions.includes("roles:manage")}
        canCreateStaff={session.permissions.includes("users:create")}
        canManageStaff={session.permissions.includes("users:manage")}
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
}: {
  page: PageKey;
  dashboard: DashboardOverview | null;
  currentUserId: string;
  canManageRoles: boolean;
  canCreateStaff: boolean;
  canManageStaff: boolean;
}) {
  switch (page) {
    case "dashboard":
      return <Dashboard data={dashboard} />;
    case "patients":
      return <Patients />;
    case "opd":
      return <OPD />;
    case "appointments":
      return <Appointments />;
    case "billing":
      return <Billing />;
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
      return <EMR />;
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
      return <Purchases />;
    case "blood-bank":
      return <BloodBank />;
    case "suppliers":
      return <Suppliers />;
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
    case "insurance":
    case "services":
      return (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground capitalize">{page.replace("-", " ")}</h1>
            <p className="text-sm text-muted-foreground mt-1">This module is reserved for future expansion.</p>
          </div>
          <div className="rounded-xl border border-dashed border-border p-12 text-center">
            <p className="text-sm text-muted-foreground">Coming soon — this module will be available in a future release.</p>
          </div>
        </div>
      );
    default:
      return <Dashboard data={dashboard} />;
  }
}
