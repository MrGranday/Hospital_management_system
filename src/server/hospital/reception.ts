import "server-only";

import { requirePermission } from "@/server/auth/require-permission";
import {
  cancelUnpaidBill,
  createBillForModule,
  nextHospitalNumber,
} from "@/server/hospital/billing-service";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type PatientRow = {
  id: string;
  mrn: string;
  full_name: string;
  father_name: string;
  phone: string;
  age_years: number;
  sex: "male" | "female";
  address: string;
  created_at: string;
};

export type DepartmentDoctorOption = {
  departmentId: string;
  departmentName: string;
  doctors: Array<{
    userId: string;
    fullName: string;
    feeMinor: number;
  }>;
};

export type AppointmentRow = {
  id: string;
  appointment_date: string;
  token_number: number;
  status: string;
  fee_minor: number;
  visit_id: string;
  visit_type: string;
  patient_id: string;
  patient_name: string;
  patient_mrn: string;
  patient_phone: string;
  doctor_id: string;
  doctor_name: string;
  department_name: string;
  bill_no: string;
  bill_status: string;
};

export async function searchPatients(query = ""): Promise<PatientRow[]> {
  const ctx = await requirePermission("patients:read");
  if (!ctx.hospitalId) return [];

  const supabase = await createSupabaseServerClient();
  let req = supabase
    .from("patients")
    .select("id, mrn, full_name, father_name, phone, age_years, sex, address, created_at")
    .eq("hospital_id", ctx.hospitalId)
    .order("created_at", { ascending: false })
    .limit(50);

  const q = query.trim();
  if (q) {
    req = req.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,mrn.ilike.%${q}%`);
  }

  const { data } = await req;
  return (data ?? []).map((p) => ({
    ...p,
    sex: p.sex === "female" ? "female" : "male",
  }));
}

export async function getReceptionSetup(): Promise<{
  departments: DepartmentDoctorOption[];
  appointments: AppointmentRow[];
}> {
  const ctx = await requirePermission("appointments:read");
  if (!ctx.hospitalId) return { departments: [], appointments: [] };

  const supabase = await createSupabaseServerClient();

  const [
    { data: depts },
    { data: docProfiles },
    { data: docUsers },
    { data: appts },
    { data: patients },
    { data: visits },
    { data: invoices },
  ] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name")
      .eq("hospital_id", ctx.hospitalId)
      .order("name"),
    supabase
      .from("doctor_profiles")
      .select("user_id, department_id, consultation_fee_minor")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("profiles")
      .select("user_id, full_name")
      .eq("hospital_id", ctx.hospitalId)
      .eq("role", "doctor")
      .eq("is_active", true),
    supabase
      .from("appointments")
      .select(
        "id, appointment_date, token_number, status, fee_minor, visit_id, patient_id, doctor_id, department_id",
      )
      .eq("hospital_id", ctx.hospitalId)
      .order("appointment_date", { ascending: false })
      .order("token_number", { ascending: true })
      .limit(100),
    supabase
      .from("patients")
      .select("id, mrn, full_name, phone")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("visits")
      .select("id, type")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("invoices")
      .select("visit_id, bill_no, status, category")
      .eq("hospital_id", ctx.hospitalId)
      .eq("category", "appointment"),
  ]);

  const docNameMap = new Map((docUsers ?? []).map((u) => [u.user_id, u.full_name]));
  const deptNameMap = new Map((depts ?? []).map((d) => [d.id, d.name]));
  const patientMap = new Map((patients ?? []).map((p) => [p.id, p]));
  const visitMap = new Map((visits ?? []).map((v) => [v.id, v]));
  const invMap = new Map((invoices ?? []).map((i) => [i.visit_id, i]));

  const departments: DepartmentDoctorOption[] = (depts ?? []).map((d) => ({
    departmentId: d.id,
    departmentName: d.name,
    doctors: (docProfiles ?? [])
      .filter((dp) => dp.department_id === d.id && docNameMap.has(dp.user_id))
      .map((dp) => ({
        userId: dp.user_id,
        fullName: docNameMap.get(dp.user_id) ?? "Doctor",
        feeMinor: dp.consultation_fee_minor,
      })),
  }));

  const appointments: AppointmentRow[] = (appts ?? []).map((a) => {
    const p = patientMap.get(a.patient_id);
    const v = visitMap.get(a.visit_id);
    const inv = invMap.get(a.visit_id);
    return {
      id: a.id,
      appointment_date: a.appointment_date,
      token_number: a.token_number,
      status: a.status,
      fee_minor: a.fee_minor,
      visit_id: a.visit_id,
      visit_type: v?.type ?? "opd",
      patient_id: a.patient_id,
      patient_name: p?.full_name ?? "Unknown",
      patient_mrn: p?.mrn ?? "",
      patient_phone: p?.phone ?? "",
      doctor_id: a.doctor_id,
      doctor_name: docNameMap.get(a.doctor_id) ?? "Doctor",
      department_name: a.department_id ? deptNameMap.get(a.department_id) ?? "" : "",
      bill_no: inv?.bill_no ?? "",
      bill_status: inv?.status ?? "unpaid",
    };
  });

  return { departments, appointments };
}

export async function registerPatient(input: {
  fullName: string;
  fatherName: string;
  phone: string;
  ageYears: number;
  sex: "male" | "female";
  address: string;
}): Promise<{ ok: true; patient: PatientRow } | { ok: false; error: string }> {
  const ctx = await requirePermission("patients:create");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const mrn = await nextHospitalNumber(ctx.hospitalId, "patient_mrn", "P");
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("patients")
    .insert({
      hospital_id: ctx.hospitalId,
      mrn,
      full_name: input.fullName,
      father_name: input.fatherName,
      phone: input.phone,
      age_years: input.ageYears,
      sex: input.sex,
      address: input.address,
      created_by: ctx.userId,
    })
    .select("id, mrn, full_name, father_name, phone, age_years, sex, address, created_at")
    .single();

  if (error || !data) return { ok: false, error: error?.message ?? "Failed to save patient." };

  return {
    ok: true,
    patient: { ...data, sex: data.sex === "female" ? "female" : "male" },
  };
}

export async function createAppointmentWithVisitAndBill(input: {
  patientId: string;
  departmentId: string;
  doctorId: string;
  visitType: "opd" | "emergency";
  appointmentDate: string;
}): Promise<
  { ok: true; tokenNumber: number; billNo: string } | { ok: false; error: string }
> {
  const ctx = await requirePermission("appointments:create");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();

  const { data: docProfile } = await admin
    .from("doctor_profiles")
    .select("consultation_fee_minor")
    .eq("hospital_id", ctx.hospitalId)
    .eq("user_id", input.doctorId)
    .maybeSingle();

  const feeMinor = docProfile?.consultation_fee_minor ?? 0;

  const { data: visit, error: visitErr } = await admin
    .from("visits")
    .insert({
      hospital_id: ctx.hospitalId,
      patient_id: input.patientId,
      type: input.visitType,
      status: "open",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (visitErr || !visit) {
    return { ok: false, error: visitErr?.message ?? "Could not create visit." };
  }

  const { data: existingTokens } = await admin
    .from("appointments")
    .select("token_number")
    .eq("hospital_id", ctx.hospitalId)
    .eq("doctor_id", input.doctorId)
    .eq("appointment_date", input.appointmentDate)
    .order("token_number", { ascending: false })
    .limit(1);

  const nextToken = (existingTokens?.[0]?.token_number ?? 0) + 1;
  const todayStr = new Date().toISOString().slice(0, 10);
  const initialStatus = input.appointmentDate <= todayStr ? "present" : "scheduled";

  const { error: apptErr } = await admin.from("appointments").insert({
    hospital_id: ctx.hospitalId,
    patient_id: input.patientId,
    doctor_id: input.doctorId,
    department_id: input.departmentId,
    visit_id: visit.id,
    appointment_date: input.appointmentDate,
    token_number: nextToken,
    status: initialStatus,
    fee_minor: feeMinor,
    created_by: ctx.userId,
  });

  if (apptErr) {
    return { ok: false, error: apptErr.message };
  }

  const bill = await createBillForModule({
    hospitalId: ctx.hospitalId,
    actorUserId: ctx.userId,
    patientId: input.patientId,
    visitId: visit.id,
    category: "appointment",
    lines: [
      {
        description: `Consultation Fee (Token #${nextToken})`,
        quantity: 1,
        unitPriceMinor: feeMinor,
      },
    ],
  });

  return { ok: true, tokenNumber: nextToken, billNo: bill.billNo };
}

export async function checkInAppointment(
  appointmentId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("appointments:update");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("appointments")
    .update({ status: "present" })
    .eq("id", appointmentId)
    .eq("hospital_id", ctx.hospitalId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function cancelAppointmentAndBill(
  appointmentId: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("appointments:cancel");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();
  const { data: appt } = await admin
    .from("appointments")
    .select("id, visit_id")
    .eq("id", appointmentId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!appt) return { ok: false, error: "Appointment not found." };

  const { error } = await admin
    .from("appointments")
    .update({ status: "cancelled" })
    .eq("id", appt.id)
    .eq("hospital_id", ctx.hospitalId);

  if (error) return { ok: false, error: error.message };

  const { data: inv } = await admin
    .from("invoices")
    .select("id")
    .eq("hospital_id", ctx.hospitalId)
    .eq("visit_id", appt.visit_id)
    .eq("category", "appointment")
    .maybeSingle();

  if (inv) {
    await cancelUnpaidBill({
      hospitalId: ctx.hospitalId,
      actorUserId: ctx.userId,
      invoiceId: inv.id,
      reason: reason || "Appointment cancelled",
    });
  }

  return { ok: true };
}
