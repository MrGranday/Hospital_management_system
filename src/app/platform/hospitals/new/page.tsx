import type { Metadata } from "next";

import { PLATFORM_PRESETS } from "@/lib/platform/presets";
import { getModules } from "@/modules/registry";

import CreateHospitalWizard, { type WizardModule } from "./create-hospital-wizard";

export const metadata: Metadata = {
  title: "Create Hospital",
};

export default function CreateHospitalPage() {
  const modules: WizardModule[] = getModules().map((mod) => ({
    key: mod.key,
    name: mod.name,
    description: mod.description,
    requires: mod.requires,
    softRequires: mod.softRequires,
    sort: mod.sort,
    isDeferred: mod.isDeferred,
    isCore: mod.isCore,
  }));

  return <CreateHospitalWizard modules={modules} presets={PLATFORM_PRESETS} />;
}
