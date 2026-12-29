import dynamicImport from "next/dynamic";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/shared/AppShell";

const ActivityLogView = dynamicImport(() =>
  import("@/features/audit-log/ActivityLogView").then((m) => m.ActivityLogView),
);
const CashierView = dynamicImport(() =>
  import("@/features/cashier/CashierView").then((m) => m.CashierView),
);
const DashboardView = dynamicImport(() =>
  import("@/features/dashboard/DashboardView").then((m) => m.DashboardView),
);
const FinanceView = dynamicImport(() =>
  import("@/features/finance/FinanceView").then((m) => m.FinanceView),
);
const IpdView = dynamicImport(() =>
  import("@/features/ipd/IpdView").then((m) => m.IpdView),
);
const LabView = dynamicImport(() =>
  import("@/features/lab/LabView").then((m) => m.LabView),
);
const OpdView = dynamicImport(() =>
  import("@/features/opd/OpdView").then((m) => m.OpdView),
);
const PharmacyView = dynamicImport(() =>
  import("@/features/pharmacy/PharmacyView").then((m) => m.PharmacyView),
);
const AppointmentsView = dynamicImport(() =>
  import("@/features/reception/AppointmentsView").then((m) => m.AppointmentsView),
);
const PatientsView = dynamicImport(() =>
  import("@/features/reception/PatientsView").then((m) => m.PatientsView),
);
const AdminSetupView = dynamicImport(() =>
  import("@/features/settings/AdminSetupView").then((m) => m.AdminSetupView),
);
const StaffView = dynamicImport(() =>
  import("@/features/staff/StaffView").then((m) => m.StaffView),
);
import { pageFromSlug } from "@/lib/app-routes";
import { isMfaSatisfied } from "@/lib/auth/mfa";
import { getAllowedPagesForRole } from "@/lib/auth/roles";
import { getAuthContext } from "@/server/auth/session";
import {
  getAdminSetupData,
  listHospitalAuditLog,
  listHospitalStaff,
} from "@/server/hospital/admin-setup";
import { getCashierData } from "@/server/hospital/cashier";
import { getRoleDashboardData } from "@/server/hospital/dashboard";
import { getFinanceReport } from "@/server/hospital/finance";
import { getIpdPageData } from "@/server/hospital/ipd";
import { getLabPageData } from "@/server/hospital/lab";
import { getOpdPageData } from "@/server/hospital/opd";
import { getPharmacyPageData } from "@/server/hospital/pharmacy";
import { getReceptionSetup, searchPatients } from "@/server/hospital/reception";

export const dynamic = "force-dynamic";

export default async function AppModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (context.mustChangePassword) redirect("/change-password");
  if (!isMfaSatisfied(context.role, context.aal)) redirect("/mfa");
  if (context.role === "super_admin") redirect("/platform");

  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const page = pageFromSlug(slug);
  const firstQuery = (key: string) => {
    const value = query[key];
    return Array.isArray(value) ? value[0] : value;
  };

  // Server-side role & IPD guard: redirect if this role cannot access this page
  const allowedPages = getAllowedPagesForRole(context.role, context.hasIpd);
  if (!allowedPages.includes(page)) {
    redirect("/app/dashboard");
  }

  const dash = await getRoleDashboardData();

  let content: React.ReactNode = null;
  switch (page) {
    case "dashboard":
      content = <DashboardView data={dash} />;
      break;
    case "settings":
      content = <AdminSetupView initial={await getAdminSetupData()} />;
      break;
    case "staff":
      content = <StaffView initialStaff={await listHospitalStaff()} hasIpd={context.hasIpd} />;
      break;
    case "activity-log":
      content = (
        <ActivityLogView
          result={await listHospitalAuditLog({
            from: firstQuery("from"),
            to: firstQuery("to"),
            username: firstQuery("username"),
            functionality: firstQuery("functionality"),
            action: firstQuery("action"),
            page: Number(firstQuery("page") ?? "1"),
          })}
        />
      );
      break;
    case "patients":
      content = <PatientsView initialPatients={await searchPatients("")} />;
      break;
    case "appointments": {
      const [patients, setup] = await Promise.all([searchPatients(""), getReceptionSetup()]);
      content = (
        <AppointmentsView
          initialPatients={patients}
          departments={setup.departments}
          initialAppointments={setup.appointments}
          today={setup.today}
        />
      );
      break;
    }
    case "cashier":
      content = <CashierView initial={await getCashierData("")} />;
      break;
    case "opd":
      content = <OpdView initial={await getOpdPageData()} />;
      break;
    case "lab": {
      const labData = await getLabPageData();
      content = <LabView orders={labData.orders} tests={labData.tests} />;
      break;
    }
    case "pharmacy":
      content = <PharmacyView initial={await getPharmacyPageData()} />;
      break;
    case "ipd":
      content = <IpdView initial={await getIpdPageData()} />;
      break;
    case "finance":
      content = <FinanceView initial={await getFinanceReport()} />;
      break;
  }

  return (
    <AppShell
      activePage={page}
      hospitalName={dash.hospitalName}
      userName={context.fullName}
      role={context.role}
      hasIpd={context.hasIpd}
    >
      {content}
    </AppShell>
  );
}
