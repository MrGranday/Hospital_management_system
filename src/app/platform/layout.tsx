import { redirect } from "next/navigation";

import { isMfaSatisfied } from "@/lib/auth/mfa";
import { signOutAction } from "@/server/auth/actions";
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
    <div className="min-h-screen bg-background flex">
      <PlatformSidebarWrapper />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-border bg-card">
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-4 px-4 py-3">
            <div className="flex items-center gap-2">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-muted-foreground"
              >
                <path d="M23 19v-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4z" />
                <path d="M21 15v-2a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v2z" />
                <path d="M3 3h18v16H3z" />
                <path d="M13 3h8v16h-8z" />
                <path d="M7 3h8v16H7z" />
              </svg>
              <span className="text-sm font-semibold text-foreground tracking-tight">
                MediCore Platform
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-block text-xs text-muted-foreground">
                {context.fullName ?? context.username ?? "Super Admin"}
              </span>
              <form action={signOutAction} className="ml-2">
                <button
                  type="submit"
                  className="inline-flex h-8 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
                >
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto bg-background px-4 py-8 md:px-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

