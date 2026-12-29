import "server-only";

import {
  doctorPrescriptionSettingsSchema,
  mapDoctorProfileSettings,
  settingsToDbRow,
  type DoctorPrescriptionSettings,
} from "@/lib/print/doctor-settings";
import { isValidIsoDate } from "@/lib/time/hospital-time";
import { requirePermission } from "@/server/auth/require-permission";
import { cancelUnpaidBill, createBillForModule } from "@/server/hospital/billing-service";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type OpdPatientCard = {
  visitId: string;
  patientId: string;
  patientName: string;
  fatherName: string;
  mrn: string;
  ageYears: number;
  sex: string;
  visitType: string;
  tokenNumber: number | null;
  appointmentStatus: string | null;
  feePaid: boolean;
  isMyPatient: boolean;
};

export type OpdVisitDetail = {
  visitId: string;
  patientId: string;
  patientName: string;
  fatherName: string;
  mrn: string;
  ageYears: number;
  sex: string;
  visitType: string;
  admission: { id: string; dischargeNote: string } | null;
  allergies: Array<{ id: string; allergy: string; note: string }>;
  checkup: {
    complaint: string;
    history: string;
    examination: string;
    diagnosis: string;
    plan: string;
    bp: string;
    pulse: string;
    temperature: string;
    weight: string;
    follow_up_date: string | null;
  } | null;
  prescriptions: Array<{
    id: string;
    status: string;
    created_at: string;
    items: Array<{
      id: string;
      medicine_name: string;
      dose: string;
      frequency: string;
      days: number;
      quantity: number;
      instruction: string;
    }>;
  }>;
  labOrders: Array<{
    id: string;
    status: string;
    created_at: string;
    items: Array<{
      id: string;
      test_name: string;
      category: string;
      result: string;
      unit: string;
      normal_range: string;
      status: string;
    }>;
  }>;
};

export type OpdPageData = {
  hasIpd: boolean;
  queue: OpdPatientCard[];
  medicines: Array<{
    id: string;
    brand_name: string;
    generic_name: string;
    form: string;
    strength: string;
    sale_price_minor: number;
  }>;
  labTests: Array<{
    id: string;
    name: string;
    category: string;
    price_minor: number;
  }>;
  prescriptionSettings: DoctorPrescriptionSettings;
};

export async function getOpdPageData(): Promise<OpdPageData> {
  const ctx = await requirePermission("opd:read");
  if (!ctx.hospitalId) {
    return {
      hasIpd: false,
      queue: [],
      medicines: [],
      labTests: [],
      prescriptionSettings: mapDoctorProfileSettings(null),
    };
  }

  const supabase = await createSupabaseServerClient();

  const [
    { data: openVisits },
    { data: patients },
    { data: appts },
    { data: invoices },
    { data: medicines },
    { data: labTests },
    { data: doctorProfile },
  ] = await Promise.all([
    supabase
      .from("visits")
      .select("id, patient_id, type, opened_at")
      .eq("hospital_id", ctx.hospitalId)
      .eq("status", "open")
      .order("opened_at", { ascending: false })
      .limit(100),
    supabase
      .from("patients")
      .select("id, mrn, full_name, father_name, age_years, sex")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("appointments")
      .select("visit_id, doctor_id, token_number, status")
      .eq("hospital_id", ctx.hospitalId)
      .neq("status", "cancelled"),
    supabase
      .from("invoices")
      .select("visit_id, status, category")
      .eq("hospital_id", ctx.hospitalId)
      .eq("category", "appointment"),
    supabase
      .from("items")
      .select("id, brand_name, generic_name, form, strength, sale_price_minor")
      .eq("hospital_id", ctx.hospitalId)
      .order("brand_name"),
    supabase
      .from("lab_tests")
      .select("id, name, category, price_minor")
      .eq("hospital_id", ctx.hospitalId)
      .order("category")
      .order("name"),
    supabase
      .from("doctor_profiles")
      .select(
        "prescription_header, prescription_footer, qualification_en, qualification_local, specialty_en, specialty_local, license_no, phone, print_paper_size, print_language, print_show_complaint, print_show_history, print_show_examination, print_show_diagnosis, print_show_tests, print_show_allergies",
      )
      .eq("hospital_id", ctx.hospitalId)
      .eq("user_id", ctx.userId)
      .maybeSingle(),
  ]);

  const patientMap = new Map((patients ?? []).map((p) => [p.id, p]));
  const apptMap = new Map((appts ?? []).map((a) => [a.visit_id, a]));
  const invMap = new Map((invoices ?? []).map((i) => [i.visit_id, i]));

  const queue: OpdPatientCard[] = (openVisits ?? [])
    .filter((v) => {
      const a = apptMap.get(v.id);
      if (!a) return false;
      if (a.status !== "present" && a.status !== "in_consultation") return false;
      const inv = invMap.get(v.id);
      return inv?.status === "paid";
    })
    .map((v) => {
      const p = patientMap.get(v.patient_id);
      const a = apptMap.get(v.id);
      const isMyPatient = a?.doctor_id === ctx.userId;

      return {
        visitId: v.id,
        patientId: v.patient_id,
        patientName: p?.full_name ?? "Unknown",
        fatherName: p?.father_name ?? "",
        mrn: p?.mrn ?? "",
        ageYears: p?.age_years ?? 0,
        sex: p?.sex ?? "",
        visitType: v.type,
        tokenNumber: a?.token_number ?? null,
        appointmentStatus: a?.status ?? null,
        feePaid: true,
        isMyPatient,
      };
    });

  return {
    hasIpd: ctx.hasIpd,
    queue,
    medicines: medicines ?? [],
    labTests: labTests ?? [],
    prescriptionSettings: mapDoctorProfileSettings(doctorProfile),
  };
}

export async function getOpdVisitDetail(visitId: string): Promise<OpdVisitDetail | null> {
  const ctx = await requirePermission("opd:read");
  if (!ctx.hospitalId) return null;

  const supabase = await createSupabaseServerClient();

  const { data: visit } = await supabase
    .from("visits")
    .select("id, patient_id, type")
    .eq("id", visitId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();
  if (!visit) return null;

  const [
    { data: patient },
    { data: allergies },
    { data: checkup },
    { data: prescriptions },
    { data: rxItems },
    { data: labOrders },
    { data: labItems },
    { data: tests },
    { data: activeAdmission },
  ] = await Promise.all([
    supabase
      .from("patients")
      .select("id, full_name, father_name, mrn, age_years, sex")
      .eq("id", visit.patient_id)
      .eq("hospital_id", ctx.hospitalId)
      .single(),
    supabase
      .from("allergies")
      .select("id, allergy, note")
      .eq("patient_id", visit.patient_id)
      .eq("hospital_id", ctx.hospitalId)
      .order("created_at", { ascending: false }),
    supabase
      .from("checkups")
      .select("complaint, history, examination, diagnosis, plan, bp, pulse, temperature, weight, follow_up_date")
      .eq("visit_id", visit.id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle(),
    supabase
      .from("prescriptions")
      .select("id, status, created_at")
      .eq("visit_id", visit.id)
      .eq("hospital_id", ctx.hospitalId)
      .order("created_at", { ascending: false }),
    supabase
      .from("prescription_items")
      .select("id, prescription_id, medicine_name, dose, frequency, days, quantity, instruction")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("lab_orders")
      .select("id, status, created_at")
      .eq("visit_id", visit.id)
      .eq("hospital_id", ctx.hospitalId)
      .order("created_at", { ascending: false }),
    supabase
      .from("lab_order_items")
      .select("id, lab_order_id, test_id, result, status")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("lab_tests")
      .select("id, name, category, unit, normal_range")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("admissions")
      .select("id, discharge_note")
      .eq("hospital_id", ctx.hospitalId)
      .eq("visit_id", visit.id)
      .is("discharged_at", null)
      .maybeSingle(),
  ]);

  const testMap = new Map((tests ?? []).map((t) => [t.id, t]));

  return {
    visitId: visit.id,
    patientId: visit.patient_id,
    patientName: patient?.full_name ?? "Unknown",
    fatherName: patient?.father_name ?? "",
    mrn: patient?.mrn ?? "",
    ageYears: patient?.age_years ?? 0,
    sex: patient?.sex ?? "",
    visitType: visit.type,
    admission: activeAdmission
      ? { id: activeAdmission.id, dischargeNote: activeAdmission.discharge_note }
      : null,
    allergies: allergies ?? [],
    checkup: checkup ?? null,
    prescriptions: (prescriptions ?? []).map((rx) => ({
      id: rx.id,
      status: rx.status,
      created_at: rx.created_at,
      items: (rxItems ?? []).filter((i) => i.prescription_id === rx.id),
    })),
    labOrders: (labOrders ?? []).map((lo) => ({
      id: lo.id,
      status: lo.status,
      created_at: lo.created_at,
      items: (labItems ?? [])
        .filter((i) => i.lab_order_id === lo.id)
        .map((i) => {
          const t = testMap.get(i.test_id);
          return {
            id: i.id,
            test_name: t?.name ?? "Test",
            category: t?.category ?? "lab",
            result: i.result,
            unit: t?.unit ?? "",
            normal_range: t?.normal_range ?? "",
            status: i.status,
          };
        }),
    })),
  };
}

export async function saveCheckup(input: {
  visitId: string;
  complaint: string;
  history: string;
  examination: string;
  diagnosis: string;
  plan: string;
  bp: string;
  pulse: string;
  temperature: string;
  weight: string;
  followUpDate: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("checkups:write");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (input.followUpDate && !isValidIsoDate(input.followUpDate)) {
    return { ok: false, error: "Invalid follow-up date." };
  }

  const admin = createSupabaseAdminClient(ctx.userId);
  const { error } = await admin.from("checkups").upsert(
    {
      hospital_id: ctx.hospitalId,
      visit_id: input.visitId,
      doctor_id: ctx.userId,
      complaint: input.complaint,
      history: input.history,
      examination: input.examination,
      diagnosis: input.diagnosis,
      plan: input.plan,
      bp: input.bp,
      pulse: input.pulse,
      temperature: input.temperature,
      weight: input.weight,
      follow_up_date: input.followUpDate || null,
      created_by: ctx.userId,
    },
    { onConflict: "hospital_id,visit_id" },
  );

  if (error) return { ok: false, error: error.message };

  await admin
    .from("appointments")
    .update({ status: "in_consultation" })
    .eq("visit_id", input.visitId)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", "present");

  return { ok: true };
}

export async function requestAdmission(
  visitId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("admissions:request");
  if (!ctx.hospitalId || !ctx.hasIpd) {
    return { ok: false, error: "IPD is not enabled for this facility." };
  }

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: visit } = await admin
    .from("visits")
    .select("id, status, type")
    .eq("id", visitId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!visit || visit.status !== "open") {
    return { ok: false, error: "Open visit not found in this hospital." };
  }
  if (visit.type === "ipd") return { ok: true };

  const { error } = await admin
    .from("visits")
    .update({ type: "ipd" })
    .eq("id", visitId)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", "open");
  if (error) return { ok: false, error: error.message };

  return { ok: true };
}

export async function saveAdmissionDischargeNote(
  admissionId: string,
  dischargeNote: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("admissions:release");
  if (!ctx.hospitalId || !ctx.hasIpd) {
    return { ok: false, error: "IPD is not enabled for this facility." };
  }
  const note = dischargeNote.trim();
  if (note.length > 2000) {
    return { ok: false, error: "Discharge note must be 2000 characters or less." };
  }

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: updated, error } = await admin
    .from("admissions")
    .update({ discharge_note: note })
    .eq("id", admissionId)
    .eq("hospital_id", ctx.hospitalId)
    .is("discharged_at", null)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!updated) return { ok: false, error: "Active admission not found." };
  return { ok: true };
}

export async function addPatientAllergy(input: {
  patientId: string;
  allergy: string;
  note: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("opd:write");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("allergies").insert({
    hospital_id: ctx.hospitalId,
    patient_id: input.patientId,
    allergy: input.allergy,
    note: input.note,
    created_by: ctx.userId,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function createPrescriptionWithBill(input: {
  visitId: string;
  patientId: string;
  items: Array<{
    medicineId: string | null;
    medicineName: string;
    dose: string;
    frequency: string;
    days: number;
    quantity: number;
    instruction: string;
  }>;
}): Promise<{ ok: true; prescriptionId: string; billNo: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("prescriptions:write");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (input.items.length === 0) return { ok: false, error: "Add at least one medicine." };

  const admin = createSupabaseAdminClient(ctx.userId);
  const hospitalId = ctx.hospitalId;
  const [{ data: visit }, { data: patient }] = await Promise.all([
    admin
      .from("visits")
      .select("id, patient_id, status")
      .eq("id", input.visitId)
      .eq("hospital_id", hospitalId)
      .maybeSingle(),
    admin
      .from("patients")
      .select("id")
      .eq("id", input.patientId)
      .eq("hospital_id", hospitalId)
      .maybeSingle(),
  ]);
  if (!visit || visit.status !== "open" || !patient || visit.patient_id !== input.patientId) {
    return { ok: false, error: "Open visit for this patient was not found in this hospital." };
  }

  const medicineIds = [
    ...new Set(
      input.items
        .map((i) => i.medicineId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const { data: catalog } =
    medicineIds.length > 0
      ? await admin
          .from("items")
          .select("id, brand_name, sale_price_minor")
          .eq("hospital_id", hospitalId)
          .in("id", medicineIds)
      : { data: [] };

  if ((catalog ?? []).length !== medicineIds.length) {
    return { ok: false, error: "One or more selected medicines were not found in this hospital." };
  }

  const priceMap = new Map((catalog ?? []).map((m) => [m.id, m]));

  const billLines = input.items
    .filter((i) => i.medicineId && priceMap.has(i.medicineId))
    .map((i) => {
      const m = priceMap.get(i.medicineId!)!;
      return {
        description: `${m.brand_name} (${i.dose})`,
        quantity: i.quantity,
        unitPriceMinor: m.sale_price_minor,
      };
    });

  let bill: Awaited<ReturnType<typeof createBillForModule>> | null = null;
  if (billLines.length > 0) {
    try {
      bill = await createBillForModule({
        hospitalId,
        actorUserId: ctx.userId,
        patientId: input.patientId,
        visitId: input.visitId,
        category: "pharmacy_patient",
        lines: billLines,
      });
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Failed to create bill." };
    }
  }

  const { data: rx, error: rxErr } = await admin
    .from("prescriptions")
    .insert({
      hospital_id: hospitalId,
      visit_id: input.visitId,
      patient_id: input.patientId,
      doctor_id: ctx.userId,
      invoice_id: bill?.invoiceId ?? null,
      status: bill && bill.totalMinor > 0 ? "waiting_payment" : "ready",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (rxErr || !rx) {
    if (bill) {
      await cancelUnpaidBill({
        hospitalId,
        actorUserId: ctx.userId,
        invoiceId: bill.invoiceId,
        reason: "Prescription creation failed",
      });
    }
    return { ok: false, error: rxErr?.message ?? "Failed to create prescription." };
  }

  const { error: itemErr } = await admin.from("prescription_items").insert(
    input.items.map((i) => ({
      hospital_id: hospitalId,
      prescription_id: rx.id,
      medicine_id: i.medicineId,
      medicine_name: i.medicineName,
      dose: i.dose,
      frequency: i.frequency,
      days: i.days,
      quantity: i.quantity,
      instruction: i.instruction,
      status: "pending",
      created_by: ctx.userId,
    })),
  );

  if (itemErr) {
    await admin
      .from("prescriptions")
      .update({ status: "cancelled" })
      .eq("id", rx.id)
      .eq("hospital_id", hospitalId);
    if (bill) {
      await cancelUnpaidBill({
        hospitalId,
        actorUserId: ctx.userId,
        invoiceId: bill.invoiceId,
        reason: "Prescription creation failed",
      });
    }
    return { ok: false, error: itemErr.message };
  }

  return { ok: true, prescriptionId: rx.id, billNo: bill?.billNo ?? "" };
}

export async function createLabOrderWithBill(input: {
  visitId: string;
  patientId: string;
  testIds: string[];
}): Promise<{ ok: true; labOrderId: string; billNo: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("opd:write");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (input.testIds.length === 0) return { ok: false, error: "Select at least one test." };

  const admin = createSupabaseAdminClient(ctx.userId);
  const hospitalId = ctx.hospitalId;
  const uniqueTestIds = [...new Set(input.testIds)];
  const [{ data: visit }, { data: patient }, { data: tests }] = await Promise.all([
    admin
      .from("visits")
      .select("id, patient_id, status")
      .eq("id", input.visitId)
      .eq("hospital_id", hospitalId)
      .maybeSingle(),
    admin
      .from("patients")
      .select("id")
      .eq("id", input.patientId)
      .eq("hospital_id", hospitalId)
      .maybeSingle(),
    admin
      .from("lab_tests")
      .select("id, name, price_minor")
      .eq("hospital_id", hospitalId)
      .in("id", uniqueTestIds),
  ]);

  if (!visit || visit.status !== "open" || !patient || visit.patient_id !== input.patientId) {
    return { ok: false, error: "Open visit for this patient was not found in this hospital." };
  }
  if (!tests || tests.length !== uniqueTestIds.length) {
    return { ok: false, error: "One or more selected tests were not found in this hospital." };
  }

  let bill: Awaited<ReturnType<typeof createBillForModule>>;
  try {
    bill = await createBillForModule({
      hospitalId,
      actorUserId: ctx.userId,
      patientId: input.patientId,
      visitId: input.visitId,
      category: "lab_patient",
      lines: tests.map((t) => ({
        description: t.name,
        quantity: 1,
        unitPriceMinor: t.price_minor,
      })),
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to create bill." };
  }

  const { data: order, error: ordErr } = await admin
    .from("lab_orders")
    .insert({
      hospital_id: hospitalId,
      patient_id: input.patientId,
      visit_id: input.visitId,
      doctor_id: ctx.userId,
      invoice_id: bill.invoiceId,
      status: bill.totalMinor > 0 ? "waiting_payment" : "new",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (ordErr || !order) {
    await cancelUnpaidBill({
      hospitalId,
      actorUserId: ctx.userId,
      invoiceId: bill.invoiceId,
      reason: "Lab order creation failed",
    });
    return { ok: false, error: ordErr?.message ?? "Failed to create lab order." };
  }

  const { error: itemErr } = await admin.from("lab_order_items").insert(
    tests.map((t) => ({
      hospital_id: hospitalId,
      lab_order_id: order.id,
      test_id: t.id,
      status: "pending",
      created_by: ctx.userId,
    })),
  );

  if (itemErr) {
    await admin
      .from("lab_orders")
      .update({ status: "cancelled" })
      .eq("id", order.id)
      .eq("hospital_id", hospitalId);
    await cancelUnpaidBill({
      hospitalId,
      actorUserId: ctx.userId,
      invoiceId: bill.invoiceId,
      reason: "Lab order creation failed",
    });
    return { ok: false, error: itemErr.message };
  }

  return { ok: true, labOrderId: order.id, billNo: bill.billNo };
}

export async function saveOwnPrescriptionSettings(
  input: DoctorPrescriptionSettings,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("doctor_profile:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  const parsed = doctorPrescriptionSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid settings." };
  }

  const admin = createSupabaseAdminClient(ctx.userId);
  const { error } = await admin.from("doctor_profiles").upsert(
    {
      hospital_id: ctx.hospitalId,
      user_id: ctx.userId,
      ...settingsToDbRow(parsed.data),
      created_by: ctx.userId,
    },
    { onConflict: "hospital_id,user_id" },
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
