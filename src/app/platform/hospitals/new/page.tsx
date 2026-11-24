import type { Metadata } from "next";

import CreateHospitalWizard from "./create-hospital-wizard";

export const metadata: Metadata = {
  title: "Create Hospital",
};

export default function CreateHospitalPage() {
  return <CreateHospitalWizard />;
}
