import "server-only";

import { requirePermission } from "@/server/auth/require-permission";
import { createBillForModule } from "@/server/hospital/billing-service";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type IpdPageData = {
  wards: Array<{
    id: string;
    name: string;
    beds: Array<{
      id: string;
      bed_number: string;
      daily_price_minor: number;
      status: string;
      admission: {
        id: string;
        visitId: string;
        patientName: string;
        patientMrn: string;
        admittedAt: string;
        dischargeNote: string;
        notes: Array<{ id: string; note: string; createdAt: string }>;
      } | null;
    }>;
  }>;
  openVisitsForAdmission: Array<{
    visitId: string;
    patientName: string;
    patientMrn: string;
    visitType: string;
  }>;
};

export async function getIpdPageData(): Promise<IpdPageData> {
  const ctx = await requirePermission("ipd:read");
  if (!ctx.hospitalId || !ctx.hasIpd) {
    return { wards: [], openVisitsForAdmission: [] };
  }

  const supabase = await createSupabaseServerClient();

  const [
    { data: wards },
    { data: beds },
    { data: admissions },
    { data: visits },
    { data: patients },
    { data: wardNotes },
  ] = await Promise.all([
    supabase.from("wards").select("id, name").eq("hospital_id", ctx.hospitalId).order("name"),
    supabase
      .from("beds")
      .select("id, ward_id, bed_number, daily_price_minor, status")
      .eq("hospital_id", ctx.hospitalId)
      .order("bed_number"),
    supabase
      .from("admissions")
      .select("id, visit_id, bed_id, admitted_at, discharge_note")
      .eq("hospital_id", ctx.hospitalId)
      .is("discharged_at", null),
    supabase
      .from("visits")
      .select("id, patient_id, type")
      .eq("hospital_id", ctx.hospitalId)
      .eq("status", "open"),
    supabase
      .from("patients")
      .select("id, mrn, full_name")
      .eq("hospital_id", ctx.hospitalId),
    supabase
      .from("ward_notes")
      .select("id, admission_id, note, created_at")
      .eq("hospital_id", ctx.hospitalId)
      .order("created_at", { ascending: false }),
  ]);

  const patientMap = new Map((patients ?? []).map((p) => [p.id, p]));
  const visitMap = new Map((visits ?? []).map((v) => [v.id, v]));
  const activeVisitIds = new Set((admissions ?? []).map((a) => a.visit_id));
  const admByBed = new Map((admissions ?? []).map((a) => [a.bed_id, a]));

  const notesByAdm = new Map<string, Array<{ id: string; note: string; createdAt: string }>>();
  for (const n of wardNotes ?? []) {
    const arr = notesByAdm.get(n.admission_id) ?? [];
    arr.push({ id: n.id, note: n.note, createdAt: n.created_at });
    notesByAdm.set(n.admission_id, arr);
  }

  return {
    wards: (wards ?? []).map((w) => ({
      id: w.id,
      name: w.name,
      beds: (beds ?? [])
        .filter((b) => b.ward_id === w.id)
        .map((b) => {
          const adm = admByBed.get(b.id);
          const v = adm ? visitMap.get(adm.visit_id) : null;
          const p = v ? patientMap.get(v.patient_id) : null;
          return {
            id: b.id,
            bed_number: b.bed_number,
            daily_price_minor: b.daily_price_minor,
            status: b.status,
            admission: adm
              ? {
                  id: adm.id,
                  visitId: adm.visit_id,
                  patientName: p?.full_name ?? "Patient",
                  patientMrn: p?.mrn ?? "",
                  admittedAt: adm.admitted_at,
                  dischargeNote: adm.discharge_note,
                  notes: notesByAdm.get(adm.id) ?? [],
                }
              : null,
          };
        }),
    })),
    openVisitsForAdmission: (visits ?? [])
      .filter((v) => !activeVisitIds.has(v.id))
      .map((v) => {
        const p = patientMap.get(v.patient_id);
        return {
          visitId: v.id,
          patientName: p?.full_name ?? "Patient",
          patientMrn: p?.mrn ?? "",
          visitType: v.type,
        };
      }),
  };
}

export async function admitPatientToBed(input: {
  visitId: string;
  bedId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("admissions:admit");
  if (!ctx.hospitalId || !ctx.hasIpd) {
    return { ok: false, error: "IPD is not enabled for this facility." };
  }

  const admin = createSupabaseAdminClient();
  const [{ data: visit }, { data: activeAdmission }] = await Promise.all([
    admin
      .from("visits")
      .select("id, status")
      .eq("id", input.visitId)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle(),
    admin
      .from("admissions")
      .select("id")
      .eq("hospital_id", ctx.hospitalId)
      .eq("visit_id", input.visitId)
      .is("discharged_at", null)
      .maybeSingle(),
  ]);

  if (!visit || visit.status !== "open") {
    return { ok: false, error: "Only open visits from this hospital can be admitted." };
  }
  if (activeAdmission) {
    return { ok: false, error: "Patient already has an active admission." };
  }

  const { data: claimedBed, error: bedErr } = await admin
    .from("beds")
    .update({ status: "occupied" })
    .eq("id", input.bedId)
    .eq("hospital_id", ctx.hospitalId)
    .eq("status", "free")
    .select("id")
    .maybeSingle();

  if (bedErr || !claimedBed) {
    return { ok: false, error: "Bed is already occupied or unavailable." };
  }

  const { error: admErr } = await admin.from("admissions").insert({
    hospital_id: ctx.hospitalId,
    visit_id: input.visitId,
    bed_id: input.bedId,
    created_by: ctx.userId,
  });

  if (admErr) {
    await admin
      .from("beds")
      .update({ status: "free" })
      .eq("id", input.bedId)
      .eq("hospital_id", ctx.hospitalId);
    return { ok: false, error: admErr.message };
  }

  await admin
    .from("visits")
    .update({ type: "ipd" })
    .eq("id", input.visitId)
    .eq("hospital_id", ctx.hospitalId);

  return { ok: true };
}

export async function addWardNote(input: {
  admissionId: string;
  note: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("ward_notes:write");
  if (!ctx.hospitalId || !ctx.hasIpd) return { ok: false, error: "IPD disabled." };
  if (!input.note.trim()) return { ok: false, error: "Enter a note." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("ward_notes").insert({
    hospital_id: ctx.hospitalId,
    admission_id: input.admissionId,
    note: input.note.trim(),
    created_by: ctx.userId,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function dischargeAndReleaseBed(input: {
  admissionId: string;
  dischargeNote: string;
}): Promise<{ ok: true; billNo?: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("admissions:release");
  if (!ctx.hospitalId || !ctx.hasIpd) return { ok: false, error: "IPD disabled." };

  const admin = createSupabaseAdminClient();
  const { data: adm } = await admin
    .from("admissions")
    .select("id, visit_id, bed_id, admitted_at, discharged_at, discharge_note")
    .eq("id", input.admissionId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!adm || adm.discharged_at) return { ok: false, error: "Active admission not found." };

  const [{ data: bed }, { data: visit }] = await Promise.all([
    admin
      .from("beds")
      .select("id, bed_number, daily_price_minor")
      .eq("id", adm.bed_id)
      .eq("hospital_id", ctx.hospitalId)
      .single(),
    admin
      .from("visits")
      .select("patient_id")
      .eq("id", adm.visit_id)
      .eq("hospital_id", ctx.hospitalId)
      .single(),
  ]);

  if (!bed || !visit) return { ok: false, error: "Bed or visit not found." };

  const ms = Math.max(0, Date.now() - new Date(adm.admitted_at).getTime());
  const days = Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24)));
  const dailyPrice = bed.daily_price_minor ?? 0;

  const { data: existingStayBill } = await admin
    .from("invoices")
    .select("id, bill_no, status")
    .eq("hospital_id", ctx.hospitalId)
    .eq("visit_id", adm.visit_id)
    .eq("category", "bed_stay")
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let createdBillNo: string | undefined;
  if (!existingStayBill && dailyPrice > 0) {
    try {
      const bill = await createBillForModule({
        hospitalId: ctx.hospitalId,
        actorUserId: ctx.userId,
        patientId: visit.patient_id,
        visitId: adm.visit_id,
        category: "bed_stay",
        lines: [
          {
            description: `Bed ${bed.bed_number} (${days} day${days > 1 ? "s" : ""})`,
            quantity: days,
            unitPriceMinor: dailyPrice,
          },
        ],
      });
      createdBillNo = bill.billNo;
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Could not create stay bill.",
      };
    }
  }

  const { data: bills } = await admin
    .from("invoices")
    .select("bill_no, total_minor, discount_minor, paid_minor, status")
    .eq("hospital_id", ctx.hospitalId)
    .eq("visit_id", adm.visit_id)
    .neq("status", "cancelled");

  const unpaidBalance = (bills ?? []).reduce(
    (sum, b) => sum + Math.max(0, b.total_minor - b.discount_minor - b.paid_minor),
    0,
  );

  if (unpaidBalance > 0) {
    const stayBill =
      createdBillNo ??
      existingStayBill?.bill_no ??
      (bills ?? []).find((b) => b.bill_no)?.bill_no ??
      "";
    return {
      ok: false,
      error: `Patient has ${unpaidBalance} AFN unpaid${stayBill ? ` (bill ${stayBill})` : ""}. Collect payment at cashier before releasing the bed.`,
    };
  }

  const { error: dischargeErr } = await admin
    .from("admissions")
    .update({
      discharged_at: new Date().toISOString(),
      discharge_note: input.dischargeNote.trim(),
    })
    .eq("id", adm.id)
    .eq("hospital_id", ctx.hospitalId)
    .is("discharged_at", null);
  if (dischargeErr) return { ok: false, error: dischargeErr.message };

  const { error: bedReleaseErr } = await admin
    .from("beds")
    .update({ status: "free" })
    .eq("id", adm.bed_id)
    .eq("hospital_id", ctx.hospitalId);
  if (bedReleaseErr) {
    await admin
      .from("admissions")
      .update({ discharged_at: null, discharge_note: adm.discharge_note })
      .eq("id", adm.id)
      .eq("hospital_id", ctx.hospitalId);
    return { ok: false, error: bedReleaseErr.message };
  }

  return { ok: true, billNo: createdBillNo };
}
