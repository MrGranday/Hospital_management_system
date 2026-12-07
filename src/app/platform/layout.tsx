import { redirect } from "next/navigation";

import { isMfaSatisfied } from "@/lib/auth/mfa";
import { getAuthContext } from "@/server/auth/session";
import { getSuperAdminContext } from "@/server/platform/guard";
import PlatformSidebarWrapper from "@/components/platform-sidebar-wrapper";

export const dynamic = "force-dynamic";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const context = await getSuperAdminContext();
  if (!context) {
    const auth = await getAuthContext();
    if (auth && !isMfaSatisfied(auth.role, auth.aal)) {
      redirect("/mfa");
    }
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen bg-background">
      <PlatformSidebarWrapper
        user={{
          name: context.fullName ?? undefined,
          username: context.username ?? undefined,
        }}
      />
      <main className="min-w-0 flex-1 overflow-y-auto bg-background">
        <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-16 md:px-6 md:pt-8 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
