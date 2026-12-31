import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/PageHeader";
import { HOSPITAL_LOGO_BUCKET } from "@/lib/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getHospitalDetails, listHospitalUsers } from "@/server/platform/hospitals";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { setHospitalStatusAction, updateHospitalAction } from "../actions";
import CreateAdminForm from "./create-admin-form";
import ResetAdminPasswordForm from "./reset-admin-password-form";

export const metadata: Metadata = {
  title: "Manage Hospital",
};

export default async function HospitalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const [hospital, users] = await Promise.all([
    getHospitalDetails(id),
    listHospitalUsers(id),
  ]);

  if (!hospital) notFound();

  const supabase = await createSupabaseServerClient();
  const logoUrl = hospital.logoPath
    ? supabase.storage.from(HOSPITAL_LOGO_BUCKET).getPublicUrl(hospital.logoPath).data.publicUrl
    : null;
  const admins = users.filter((u) => u.role === "hospital_admin");

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link
          href="/platform/hospitals"
          className="inline-flex text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline"
        >
          ← Back to Hospitals
        </Link>
        <PageHeader
          title={hospital.nameEn}
          description={`${hospital.code} · ${hospital.hasIpd ? "Hospital (with IPD)" : "Clinic (no IPD)"} · ${hospital.status}`}
          actions={
            <form action={setHospitalStatusAction}>
              <input type="hidden" name="hospitalId" value={hospital.id} />
              <input
                type="hidden"
                name="status"
                value={hospital.status === "active" ? "suspended" : "active"}
              />
              <Button
                type="submit"
                variant={hospital.status === "active" ? "destructive" : "default"}
              >
                {hospital.status === "active" ? "Suspend Hospital" : "Activate Hospital"}
              </Button>
            </form>
          }
        />
      </div>

      {query.error ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {query.error}
        </p>
      ) : null}

      <form action={updateHospitalAction} encType="multipart/form-data" className="space-y-4 rounded-xl border border-border bg-card p-6">
        <h2 className="text-base font-semibold">Hospital Details</h2>
        <input type="hidden" name="hospitalId" value={hospital.id} />
        <input type="hidden" name="timezone" value={hospital.timezone} />
        <input type="hidden" name="currency" value={hospital.currency} />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="nameEn">Name (English)</Label>
            <Input id="nameEn" name="nameEn" defaultValue={hospital.nameEn} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nameLocal">Local Name (Dari / Pashto)</Label>
            <Input id="nameLocal" name="nameLocal" dir="rtl" defaultValue={hospital.nameLocal} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phones">Phones (comma-separated)</Label>
            <Input id="phones" name="phones" defaultValue={hospital.phones.join(", ")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="address">Address</Label>
            <Input id="address" name="address" defaultValue={hospital.address} />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="logo">Hospital Logo</Label>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={`${hospital.nameEn} logo`}
              className="h-16 w-16 rounded border border-border bg-white object-contain p-1"
            />
          ) : (
            <p className="text-xs text-muted-foreground">No logo uploaded.</p>
          )}
          <Input
            id="logo"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="max-w-xs"
          />
          <p className="text-xs text-muted-foreground">
            PNG, JPEG or WebP up to 2 MB. Leave empty to keep the current logo.
          </p>
        </div>

        <div className="flex items-center gap-4 pt-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="hasIpd"
              value="true"
              defaultChecked={hospital.hasIpd}
            />
            Hospital (with IPD)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="hasIpd"
              value="false"
              defaultChecked={!hospital.hasIpd}
            />
            Clinic (no IPD)
          </label>
        </div>

        <Button type="submit">Save Changes</Button>
      </form>

      <div className="space-y-4">
        <h2 className="text-base font-semibold">Hospital Administrators ({admins.length})</h2>
        <div className="space-y-3">
          {admins.map((admin) => (
            <div
              key={admin.user_id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4"
            >
              <div>
                <div className="font-medium">{admin.full_name}</div>
                <div className="text-xs text-muted-foreground">@{admin.username}</div>
              </div>
              <ResetAdminPasswordForm hospitalId={hospital.id} userId={admin.user_id} />
            </div>
          ))}
        </div>

        <CreateAdminForm hospitalId={hospital.id} />
      </div>
    </div>
  );
}
