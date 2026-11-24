import Link from "next/link";
import { notFound } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

import { getHospital } from "@/server/platform/hospitals";
import { getHospitalModules } from "@/server/platform/modules";
import { setHospitalStatusAction } from "../actions";
import ResetAdminPasswordForm from "./reset-admin-password-form";
import HospitalModulesTab from "./modules-tab";
import HospitalSupportSessionsTab from "./support-sessions-tab";

export default async function HospitalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const hospital = await getHospital(id);
  if (!hospital) notFound();

  const [modules] = await Promise.all([getHospitalModules(id)]);

  const createdAt = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: hospital.timezone,
  }).format(new Date(hospital.created_at));

  const searchParamsObj = await searchParams;
  const error =
    searchParamsObj && typeof searchParamsObj === "object" && "error" in searchParamsObj
      ? String(searchParamsObj.error)
      : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <Link href="/platform/hospitals" className="text-xs text-muted-foreground hover:underline">
            Back to hospitals
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{hospital.name}</h1>
          <p className="font-mono text-sm text-muted-foreground">{hospital.code}</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-xs capitalize ${
              hospital.status === "active"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : hospital.status === "suspended"
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-muted text-muted-foreground border-border"
            }`}
          >
            {hospital.status}
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="modules">Modules</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="support">Support Sessions</TabsTrigger>
          <TabsTrigger value="status">Status</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <OverviewTab hospital={hospital} createdAt={createdAt} />
        </TabsContent>

        <TabsContent value="modules" className="mt-6">
          <HospitalModulesTab hospitalId={id} modules={modules} />
        </TabsContent>

        <TabsContent value="users" className="mt-6">
          <UsersTab hospital={hospital} />
        </TabsContent>

        <TabsContent value="support" className="mt-6">
          <HospitalSupportSessionsTab hospitalId={id} />
        </TabsContent>

        <TabsContent value="status" className="mt-6">
          <StatusTab hospital={hospital} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OverviewTab({
  hospital,
  createdAt,
}: {
  hospital: {
    id: string;
    code: string;
    name: string;
    status: string;
    country: string;
    timezone: string;
    currency: string;
    created_at: string;
  };
  createdAt: string;
}) {
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Details</h2>
        <dl className="mt-4 grid gap-4 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Status</dt>
            <dd className="capitalize">{hospital.status}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Country</dt>
            <dd>{hospital.country}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Timezone</dt>
            <dd>{hospital.timezone}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Currency</dt>
            <dd>{hospital.currency}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Created</dt>
            <dd>{createdAt}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Access</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Suspending a hospital blocks new sessions. It does not delete data.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {hospital.status === "active" ? (
            <form action={setHospitalStatusAction}>
              <input type="hidden" name="hospitalId" value={hospital.id} />
              <input type="hidden" name="status" value="suspended" />
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
              >
                Suspend hospital
              </button>
            </form>
          ) : null}

          {hospital.status === "suspended" ? (
            <form action={setHospitalStatusAction}>
              <input type="hidden" name="hospitalId" value={hospital.id} />
              <input type="hidden" name="status" value="active" />
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Reactivate hospital
              </button>
            </form>
          ) : null}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Administrator password</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Generates a one-time password for the hospital administrator and forces a change at
          the next sign-in. The password is shown once.
        </p>
        <div className="mt-4">
          <ResetAdminPasswordForm hospitalId={hospital.id} />
        </div>
      </div>
    </div>
  );
}

function UsersTab({ hospital }: { hospital: { id: string; name: string } }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">Hospital Users</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Manage administrator accounts for {hospital.name}. Additional user management is done
        from the hospital admin console.
      </p>
      <div className="mt-4 rounded-lg border border-border p-4">
        <p className="text-sm text-muted-foreground">
          User list coming in Phase 1.2. Currently, only the initial hospital administrator
          account exists (created during provisioning).
        </p>
      </div>
    </div>
  );
}

function StatusTab({ hospital }: { hospital: { id: string; name: string; status: string } }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">Hospital Lifecycle</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Current status: <span className="font-medium capitalize">{hospital.status}</span>
      </p>
      <div className="mt-4">
        <p className="text-xs text-muted-foreground mb-2">
          Transitions: active → suspended → active, or active → archived (read-only).
        </p>
        {hospital.status === "active" && (
          <form action={setHospitalStatusAction}>
            <input type="hidden" name="hospitalId" value={hospital.id} />
            <input type="hidden" name="status" value="suspended" />
            <Button type="submit" className="mt-2">
              Suspend hospital
            </Button>
          </form>
        )}
        {hospital.status === "suspended" && (
          <form action={setHospitalStatusAction}>
            <input type="hidden" name="hospitalId" value={hospital.id} />
            <input type="hidden" name="status" value="active" />
            <Button type="submit" className="mt-2">
              Reactivate hospital
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
