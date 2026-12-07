import Link from "next/link";
import { notFound } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { toLoginUsername } from "@/lib/auth/identifier";
import {
  getHospital,
  getHospitalUsage,
  listHospitalUsers,
  listPlatformAuditEvents,
  listSupportSessions,
  type HospitalDetails,
  type HospitalStatus,
  type HospitalSummary,
  type HospitalUsage,
  type HospitalUser,
  type PlatformAuditEvent,
  type SupportSession,
} from "@/server/platform/hospitals";
import { getHospitalModules } from "@/server/platform/modules";
import { setHospitalStatusAction, updateHospitalAction } from "../actions";
import CreateAdminForm from "./create-admin-form";
import ResetAdminPasswordForm from "./reset-admin-password-form";
import HospitalModulesTab from "./modules-tab";
import HospitalSupportSessionsTab from "./support-sessions-tab";

const STATUS_STYLES: Record<HospitalStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  suspended: "bg-amber-50 text-amber-700 border-amber-200",
  archived: "bg-muted text-muted-foreground border-border",
};

function formatTimestamp(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export default async function HospitalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const hospital = await getHospital(id);
  if (!hospital) notFound();

  const [modules, users, usage, events, supportSessions, query] = await Promise.all([
    getHospitalModules(id),
    listHospitalUsers(id),
    getHospitalUsage(id),
    listPlatformAuditEvents(50),
    listSupportSessions(id),
    searchParams,
  ]);

  const hospitalEvents = events.filter((event) => event.hospital_id === id).slice(0, 10);
  const error = typeof query.error === "string" ? query.error : undefined;
  const createdAt = formatTimestamp(hospital.created_at, hospital.timezone);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link href="/platform/hospitals" className="text-xs text-muted-foreground hover:underline">
            Back to hospitals
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{hospital.name}</h1>
          <p className="font-mono text-sm text-muted-foreground">{hospital.code}</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-xs capitalize ${STATUS_STYLES[hospital.status]}`}
          >
            {hospital.status}
          </span>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        </div>
      ) : null}

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="modules">Modules</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="support">Support sessions</TabsTrigger>
          <TabsTrigger value="status">Status</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <OverviewTab
            hospital={hospital}
            usage={usage}
            createdAt={createdAt}
            moduleCount={modules.filter((mod) => mod.enabled).length}
            userCount={users.length}
            events={hospitalEvents}
          />
        </TabsContent>

        <TabsContent value="modules" className="mt-6">
          <HospitalModulesTab hospitalId={id} modules={modules} />
        </TabsContent>

        <TabsContent value="users" className="mt-6">
          <UsersTab hospital={hospital} users={users} />
        </TabsContent>

        <TabsContent value="support" className="mt-6">
          <HospitalSupportSessionsTab hospitalId={id} sessions={supportSessions} />
        </TabsContent>

        <TabsContent value="status" className="mt-6">
          <StatusTab hospital={hospital} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function UsageCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function OverviewTab({
  hospital,
  usage,
  createdAt,
  moduleCount,
  userCount,
  events,
}: {
  hospital: HospitalDetails;
  usage: HospitalUsage;
  createdAt: string;
  moduleCount: number;
  userCount: number;
  events: PlatformAuditEvent[];
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <UsageCard label="Patients" value={usage.patients} />
        <UsageCard label="Visits" value={usage.visits} />
        <UsageCard label="Invoices" value={usage.invoices} />
        <UsageCard label="Lab orders" value={usage.lab_orders} />
      </div>

      <section className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">Hospital profile</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Basic information used across the hospital workspace. The code cannot be changed.
            </p>
          </div>
          <dl className="flex flex-wrap gap-4 text-xs">
            <div>
              <dt className="text-muted-foreground">Status</dt>
              <dd className="font-medium capitalize">{hospital.status}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Code</dt>
              <dd className="font-mono font-medium">{hospital.code}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Created</dt>
              <dd>{createdAt}</dd>
            </div>
          </dl>
        </div>

        <form action={updateHospitalAction} className="mt-5 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="hospitalId" value={hospital.id} />

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="hospital-name">Hospital name</Label>
            <Input
              id="hospital-name"
              name="name"
              defaultValue={hospital.name}
              required
              minLength={2}
              maxLength={120}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="hospital-country">Country code</Label>
            <Input
              id="hospital-country"
              name="country"
              defaultValue={hospital.country}
              required
              minLength={2}
              maxLength={2}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="hospital-timezone">Timezone</Label>
            <Input
              id="hospital-timezone"
              name="timezone"
              defaultValue={hospital.timezone}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="hospital-currency">Currency code</Label>
            <Input
              id="hospital-currency"
              name="currency"
              defaultValue={hospital.currency}
              required
              minLength={3}
              maxLength={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="hospital-tax-rate">Tax rate (%)</Label>
            <Input
              id="hospital-tax-rate"
              name="taxRate"
              type="number"
              min="0"
              max="100"
              step="0.01"
              defaultValue={hospital.taxRate}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="hospital-phone">Hospital phone</Label>
            <Input
              id="hospital-phone"
              name="phone"
              defaultValue={hospital.phone ?? ""}
              maxLength={30}
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="hospital-address">Address</Label>
            <Input
              id="hospital-address"
              name="address"
              defaultValue={hospital.address ?? ""}
              maxLength={200}
            />
          </div>

          <div className="sm:col-span-2">
            <Button type="submit">Save hospital profile</Button>
          </div>
        </form>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">Footprint</h2>
          <dl className="mt-4 grid gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Enabled modules</dt>
              <dd>{moduleCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">User accounts</dt>
              <dd>{userCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Prescriptions</dt>
              <dd>{usage.prescriptions}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Last activity</dt>
              <dd>
                {hospital.last_activity_at
                  ? formatTimestamp(hospital.last_activity_at, hospital.timezone)
                  : "No recorded activity"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">Administrator password</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Generates a one-time password for the first administrator and forces a change at the
            next sign-in.
          </p>
          <div className="mt-4">
            <ResetAdminPasswordForm hospitalId={hospital.id} />
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent platform actions</h2>
          <Link href="/platform/audit" className="text-xs text-primary hover:underline">
            View all
          </Link>
        </div>
        {events.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No platform actions recorded for this hospital yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">When</th>
                  <th className="px-4 py-2 font-medium">Action</th>
                  <th className="px-4 py-2 font-medium">Target</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={`${event.occurred_at}-${event.id}`} className="border-t border-border">
                    <td className="px-4 py-2 text-xs text-muted-foreground">
                      {formatTimestamp(event.occurred_at, hospital.timezone)}
                    </td>
                    <td className="px-4 py-2 text-xs font-medium">{event.action}</td>
                    <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                      {event.table_name}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function UsersTab({ hospital, users }: { hospital: HospitalSummary; users: HospitalUser[] }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold">Hospital users</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Accounts in {hospital.name}. Additional staff accounts are created by the hospital
          administrator.
        </p>
      </div>

      <CreateAdminForm hospitalId={hospital.id} />

      {users.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No user accounts found for this hospital.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">User</th>
                <th className="px-4 py-2 font-medium">Role</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Created</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.user_id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <p className="font-medium">{user.full_name}</p>
                    <p className="break-all font-mono text-xs text-muted-foreground">
                      {user.username ? toLoginUsername(user.username) : user.user_id}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">{user.role_name ?? "No role"}</td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 capitalize ${
                        user.is_active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-border bg-muted text-muted-foreground"
                      }`}
                    >
                      {user.is_active ? "active" : "disabled"}
                    </span>
                    {user.must_change_password ? (
                      <span className="ml-2 text-[10px] uppercase tracking-wider text-amber-700">
                        password change
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatTimestamp(user.created_at, hospital.timezone)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {user.role_key === "hospital_admin" ? (
                      <ResetAdminPasswordForm
                        hospitalId={hospital.id}
                        userId={user.user_id}
                        label="Reset password"
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">Managed by hospital</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatusTab({ hospital }: { hospital: HospitalSummary }) {
  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h2 className="text-sm font-semibold">Hospital lifecycle</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Current status: <span className="font-medium capitalize">{hospital.status}</span>. Suspend
          blocks new sessions; archive makes the hospital read-only. Data is never deleted here.
        </p>
      </div>

      {hospital.status === "active" ? (
        <form action={setHospitalStatusAction} className="space-y-3 rounded-lg border border-border p-4">
          <input type="hidden" name="hospitalId" value={hospital.id} />
          <input type="hidden" name="status" value="suspended" />
          <Label htmlFor="suspend-reason">Reason for suspension</Label>
          <Textarea
            id="suspend-reason"
            name="reason"
            required
            minLength={10}
            placeholder="Explain why this hospital is being suspended."
          />
          <Button type="submit" variant="outline">
            Suspend hospital
          </Button>
        </form>
      ) : null}

      {hospital.status === "suspended" ? (
        <form action={setHospitalStatusAction} className="space-y-3 rounded-lg border border-border p-4">
          <input type="hidden" name="hospitalId" value={hospital.id} />
          <input type="hidden" name="status" value="active" />
          <Label htmlFor="reactivate-reason">Reason for reactivation</Label>
          <Textarea
            id="reactivate-reason"
            name="reason"
            placeholder="Optional note for the audit trail."
          />
          <Button type="submit">Reactivate hospital</Button>
        </form>
      ) : null}

      {hospital.status !== "archived" ? (
        <form action={setHospitalStatusAction} className="space-y-3 rounded-lg border border-border p-4">
          <input type="hidden" name="hospitalId" value={hospital.id} />
          <input type="hidden" name="status" value="archived" />
          <Label htmlFor="archive-reason">Reason for archiving</Label>
          <Textarea
            id="archive-reason"
            name="reason"
            required
            minLength={10}
            placeholder="Explain why this hospital is being archived."
          />
          <Button type="submit" variant="destructive">
            Archive hospital
          </Button>
        </form>
      ) : (
        <p className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
          This hospital is archived. Reactivate it before making further changes.
        </p>
      )}
    </div>
  );
}
