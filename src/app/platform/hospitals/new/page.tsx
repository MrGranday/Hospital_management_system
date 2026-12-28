import type { Metadata } from "next";

import NewHospitalForm from "./new-hospital-form";

export const metadata: Metadata = {
  title: "Register Hospital",
};

export default function NewHospitalPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Register Hospital / Clinic</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Creates an isolated tenant with AFN currency and Asia/Kabul timezone defaults.
        </p>
      </div>
      <NewHospitalForm />
    </div>
  );
}
