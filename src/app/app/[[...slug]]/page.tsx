import { redirect } from "next/navigation";

import { AppShell } from "@/components/shared/AppShell";
import { ActivityLogView } from "@/features/audit-log/ActivityLogView";
import { CashierView } from "@/features/cashier/CashierView";
import { DashboardView } from "@/features/dashboard/DashboardView";
import { FinanceView } from "@/features/finance/FinanceView";
import { IpdView } from "@/features/ipd/IpdView";
import { LabView } from "@/features/lab/LabView";
import { OpdView } from "@/features/opd/OpdView";
import { PharmacyView } from "@/features/pharmacy/PharmacyView";
import { AppointmentsView } from "@/features/reception/AppointmentsView";
import { PatientsView } from "@/features/reception/PatientsView";
import { AdminSetupView } from "@/features/settings/AdminSetupView";
import { StaffView } from "@/features/staff/StaffView";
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
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (context.mustChangePassword) redirect("/change-password");
  if (!isMfaSatisfied(context.role, context.aal)) redirect("/mfa");
  if (context.role === "super_admin") redirect("/platform");

  const { slug } = await params;
  const page = pageFromSlug(slug);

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
      content = <ActivityLogView events={await listHospitalAuditLog()} />;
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
