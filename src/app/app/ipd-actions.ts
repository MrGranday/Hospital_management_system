"use server";

import { revalidatePath } from "next/cache";

import {
  addWardNote,
  admitPatientToBed,
  dischargeAndReleaseBed,
  transferAdmissionBed,
} from "@/server/hospital/ipd";

export async function admitPatientAction(visitId: string, bedId: string) {
  const res = await admitPatientToBed({ visitId, bedId });
  if (res.ok) {
    revalidatePath("/app/ipd");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function addWardNoteAction(admissionId: string, note: string) {
  const res = await addWardNote({ admissionId, note });
  if (res.ok) revalidatePath("/app/ipd");
  return res;
}

export async function transferBedAction(admissionId: string, newBedId: string) {
  const res = await transferAdmissionBed({ admissionId, newBedId });
  if (res.ok) revalidatePath("/app/ipd");
  return res;
}

export async function dischargeBedAction(admissionId: string, dischargeNote: string) {
  const res = await dischargeAndReleaseBed({ admissionId, dischargeNote });
  revalidatePath("/app/ipd");
  revalidatePath("/app/cashier");
  return res;
}
