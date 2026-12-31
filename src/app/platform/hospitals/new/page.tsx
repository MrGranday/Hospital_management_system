import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

import NewHospitalForm from "./new-hospital-form";

export const metadata: Metadata = {
  title: "Register Hospital",
};

export default function NewHospitalPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="border-b border-border pb-5">
        <Link
          href="/platform/hospitals"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to hospitals
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-clay-deep">
              Platform onboarding
            </p>
            <h1 className="mt-2 text-[1.85rem] font-semibold leading-[1.05] tracking-[-0.045em] text-foreground">
              Register Hospital / Clinic
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Create an isolated tenant in six short steps. Timezone Asia/Kabul and currency AFN
              are set automatically.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Isolated tenant data
          </div>
        </div>
      </header>
      <NewHospitalForm />
    </div>
  );
}
