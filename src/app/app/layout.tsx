import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AppShell } from "@/components/shared/AppShell";
import { isMfaSatisfied } from "@/lib/auth/mfa";
import { getAuthContext } from "@/server/auth/session";
import { getCachedHospitalMeta } from "@/server/hospital/cache";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (context.mustChangePassword) redirect("/change-password");
  if (!isMfaSatisfied(context.role, context.aal)) redirect("/mfa");
  if (context.role === "super_admin") redirect("/platform");

  const meta = context.hospitalId
    ? await getCachedHospitalMeta(context.hospitalId)
    : null;

  return (
    <AppShell
      hospitalName={meta?.nameEn ?? "Clinic"}
      userName={context.fullName}
      role={context.role}
      hasIpd={meta?.hasIpd ?? context.hasIpd}
    >
      {children}
    </AppShell>
  );
}
