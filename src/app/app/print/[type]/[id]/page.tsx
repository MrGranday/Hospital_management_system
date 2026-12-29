import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";

import { PrintButton } from "@/components/shared/PrintButton";
import {
  isRtlPrintLanguage,
  printFrequency,
  printInstruction,
  printLabel,
} from "@/lib/i18n/print-labels";
import { HOSPITAL_LOGO_BUCKET } from "@/lib/logo";
import {
  isPrintLanguage,
  mapDoctorProfileSettings,
  type PrintLanguage,
} from "@/lib/print/doctor-settings";
import { permissionSatisfied } from "@/lib/permissions/catalog";
import {
  formatIsoDateForDisplay,
  formatTimestampForDisplay,
  isCalendarSystem,
  todayInTimeZone,
  type CalendarSystem,
} from "@/lib/time/hospital-time";
import { getAuthContext } from "@/server/auth/session";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export const dynamic = "force-dynamic";

const PRINT_PERMISSIONS: Record<string, string> = {
  prescription: "opd:read",
  lab: "lab:print",
  "test-request": "lab:print",
  token: "appointments:print",
  walkin: "billing:print",
  "lab-walkin": "billing:print",
  receipt: "billing:print",
  clearance: "billing:print",
};

export default async function PrintTemplatePage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.hospitalId) redirect("/login");

  const { type, id } = await params;
  const requiredPermission = PRINT_PERMISSIONS[type];
  if (!requiredPermission || !permissionSatisfied(ctx.permissions, requiredPermission)) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient(ctx.userId);

  const [{ data: hospital }, { data: settings }] = await Promise.all([
    supabase
      .from("hospitals")
      .select("name_en, name_local, address, phones, timezone, logo_path")
      .eq("id", ctx.hospitalId)
      .single(),
    supabase
      .from("hospital_settings")
      .select("calendar, print_language")
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle(),
  ]);

  const timeZone = hospital?.timezone ?? undefined;
  const calendar: CalendarSystem = isCalendarSystem(settings?.calendar)
    ? settings.calendar
    : "gregorian";
  const hospitalLanguage: PrintLanguage = isPrintLanguage(settings?.print_language)
    ? settings.print_language
    : "en";
  const logoUrl = hospital?.logo_path
    ? supabase.storage.from(HOSPITAL_LOGO_BUCKET).getPublicUrl(hospital.logo_path).data.publicUrl
    : null;

  const header = (
    <div className="border-b-2 border-black pb-3 mb-4 flex justify-between items-start gap-4">
      <div className="flex items-start gap-3">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="h-14 w-14 object-contain" />
        ) : null}
        <div>
          <div className="text-lg font-bold">{hospital?.name_en ?? "Hospital"}</div>
          <div className="text-xs">{hospital?.address}</div>
          <div className="text-xs">{(hospital?.phones ?? []).join(" | ")}</div>
        </div>
      </div>
      <div dir="rtl" className="text-right">
        <div className="text-lg font-bold">{hospital?.name_local || hospital?.name_en}</div>
        <div className="text-xs">
          {formatIsoDateForDisplay(todayInTimeZone(timeZone), timeZone, calendar)}
        </div>
      </div>
    </div>
  );

  let body: ReactNode = null;
  let paperSize: "A4" | "A5" = "A4";

  if (type === "prescription") {
    const { data: rx } = await supabase
      .from("prescriptions")
      .select("id, visit_id, patient_id, doctor_id, created_at")
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!rx) notFound();

    const [
      { data: patient },
      { data: checkup },
      { data: items },
      { data: doc },
      { data: docProf },
      { data: allergyRows },
      { data: labOrders },
    ] = await Promise.all([
      supabase
        .from("patients")
        .select("mrn, full_name, father_name, age_years, sex")
        .eq("id", rx.patient_id)
        .single(),
      supabase
        .from("checkups")
        .select(
          "complaint, history, examination, diagnosis, plan, bp, pulse, temperature, weight, follow_up_date",
        )
        .eq("visit_id", rx.visit_id)
        .eq("hospital_id", ctx.hospitalId)
        .maybeSingle(),
      supabase
        .from("prescription_items")
        .select("medicine_name, dose, frequency, days, quantity, instruction")
        .eq("prescription_id", rx.id)
        .eq("hospital_id", ctx.hospitalId),
      admin
        .from("profiles")
        .select("full_name")
        .eq("user_id", rx.doctor_id)
        .eq("hospital_id", ctx.hospitalId)
        .maybeSingle(),
      supabase
        .from("doctor_profiles")
        .select(
          "department_id, prescription_header, prescription_footer, qualification_en, qualification_local, specialty_en, specialty_local, license_no, phone, print_paper_size, print_language, print_show_complaint, print_show_history, print_show_examination, print_show_diagnosis, print_show_tests, print_show_allergies",
        )
        .eq("user_id", rx.doctor_id)
        .eq("hospital_id", ctx.hospitalId)
        .maybeSingle(),
      supabase
        .from("allergies")
        .select("allergy, note")
        .eq("patient_id", rx.patient_id)
        .eq("hospital_id", ctx.hospitalId)
        .order("created_at", { ascending: false }),
      supabase
        .from("lab_orders")
        .select("id")
        .eq("visit_id", rx.visit_id)
        .eq("hospital_id", ctx.hospitalId)
        .neq("status", "cancelled"),
    ]);

    const settingsView = mapDoctorProfileSettings(docProf);
    const lang = settingsView.printLanguage;
    const rtl = isRtlPrintLanguage(lang);
    const t = (key: Parameters<typeof printLabel>[1]) => printLabel(lang, key);
    paperSize = settingsView.printPaperSize;

    let advisedTests: string[] = [];
    if (settingsView.printShowTests && labOrders && labOrders.length > 0) {
      const orderIds = labOrders.map((o) => o.id);
      const { data: labItems } = await supabase
        .from("lab_order_items")
        .select("test_id")
        .eq("hospital_id", ctx.hospitalId)
        .in("lab_order_id", orderIds);
      const testIds = Array.from(new Set((labItems ?? []).map((i) => i.test_id)));
      if (testIds.length > 0) {
        const { data: tests } = await supabase
          .from("lab_tests")
          .select("id, name")
          .eq("hospital_id", ctx.hospitalId)
          .in("id", testIds);
        const nameMap = new Map((tests ?? []).map((test) => [test.id, test.name]));
        advisedTests = testIds.map((testId) => nameMap.get(testId)).filter(Boolean) as string[];
      }
    }

    let departmentName = "";
    if (docProf?.department_id) {
      const { data: dept } = await supabase
        .from("departments")
        .select("name")
        .eq("id", docProf.department_id)
        .eq("hospital_id", ctx.hospitalId)
        .maybeSingle();
      departmentName = dept?.name ?? "";
    }

    const qualification =
      lang === "en"
        ? settingsView.qualificationEn || settingsView.qualificationLocal
        : settingsView.qualificationLocal || settingsView.qualificationEn;
    const specialty =
      lang === "en"
        ? settingsView.specialtyEn || settingsView.specialtyLocal
        : settingsView.specialtyLocal || settingsView.specialtyEn;
    const allergyText = (allergyRows ?? [])
      .map((a) => (a.note ? `${a.allergy} (${a.note})` : a.allergy))
      .join(", ");
    const vitals = [
      checkup?.bp ? `BP: ${checkup.bp}` : "",
      checkup?.pulse ? `Pulse: ${checkup.pulse}` : "",
      checkup?.temperature ? `Temp: ${checkup.temperature}` : "",
      checkup?.weight ? `${t("weight")}: ${checkup.weight}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const patientSex =
      patient?.sex === "male" ? t("male") : patient?.sex === "female" ? t("female") : patient?.sex;

    body = (
      <div dir={rtl ? "rtl" : "ltr"} className="space-y-4">
        <div className="border-b border-black pb-2 text-sm flex justify-between gap-3">
          <div>
            <strong>{doc?.full_name}</strong>
            {qualification ? <div className="text-xs">{qualification}</div> : null}
            {specialty ? <div className="text-xs">{specialty}</div> : null}
            <div className="text-xs">
              {departmentName ? `${t("department")}: ${departmentName}` : ""}
              {settingsView.licenseNo ? ` · ${t("license")}: ${settingsView.licenseNo}` : ""}
              {settingsView.phone ? ` · ${t("phone")}: ${settingsView.phone}` : ""}
            </div>
            {settingsView.prescriptionHeader ? (
              <div className="text-xs mt-1">{settingsView.prescriptionHeader}</div>
            ) : null}
          </div>
          <div className="text-xs whitespace-nowrap">
            {t("date")}: {formatTimestampForDisplay(rx.created_at, timeZone, calendar)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-black pb-2 text-xs">
          <div>
            {t("patient")}: <strong>{patient?.full_name}</strong> | {t("father")}:{" "}
            {patient?.father_name || "—"}
          </div>
          <div>
            {t("mrn")}: <strong>{patient?.mrn}</strong> | {t("age")}/{t("sex")}:{" "}
            {patient?.age_years}y / {patientSex}
          </div>
          {vitals ? (
            <div className="col-span-2">
              {t("examination")} / Vitals: {vitals}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-4 min-h-[220px]">
          <div className="col-span-1 border-r border-black pr-3 text-xs space-y-2">
            {settingsView.printShowComplaint ? (
              <div>
                <strong>{t("complaint")}:</strong> {checkup?.complaint || "—"}
              </div>
            ) : null}
            {settingsView.printShowHistory ? (
              <div>
                <strong>{t("history")}:</strong> {checkup?.history || "—"}
              </div>
            ) : null}
            {settingsView.printShowExamination ? (
              <div>
                <strong>{t("examination")}:</strong> {checkup?.examination || vitals || "—"}
              </div>
            ) : null}
            {settingsView.printShowDiagnosis ? (
              <div>
                <strong>{t("diagnosis")}:</strong> {checkup?.diagnosis || "—"}
              </div>
            ) : null}
            {settingsView.printShowAllergies && allergyText ? (
              <div>
                <strong>{t("allergies")}:</strong> {allergyText}
              </div>
            ) : null}
            {settingsView.printShowTests && advisedTests.length > 0 ? (
              <div>
                <strong>{t("tests")}:</strong> {advisedTests.join(", ")}
              </div>
            ) : null}
          </div>
          <div className="col-span-2 text-sm space-y-2">
            <div className="font-bold">
              {t("prescription")} / Rx
            </div>
            {(items ?? []).map((item, idx) => (
              <div key={idx} className="border-b border-dotted border-gray-400 pb-1.5">
                <div className="font-semibold">
                  {idx + 1}. {item.medicine_name}
                </div>
                <div className="text-xs">
                  {item.dose} — {printFrequency(item.frequency, lang)} — {item.days} {t("days")} (
                  {t("quantity")}: {item.quantity}) · {printInstruction(item.instruction, lang)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {checkup?.follow_up_date ? (
          <div className="text-xs border-t border-black pt-2">
            <strong>{t("followUp")}:</strong>{" "}
            {formatIsoDateForDisplay(checkup.follow_up_date, timeZone, calendar)}
          </div>
        ) : null}

        <div className="border-t border-black pt-3 flex justify-between text-xs">
          <div>
            <strong>{t("advice")}:</strong>{" "}
            {checkup?.plan || settingsView.prescriptionFooter || "—"}
          </div>
          <div className="text-right">
            <div>{t("signatureStamp")}</div>
            <div className="mt-6 border-t border-black w-32" />
          </div>
        </div>
      </div>
    );
  } else if (type === "lab") {
    const t = (key: Parameters<typeof printLabel>[1]) => printLabel(hospitalLanguage, key);
    const rtl = isRtlPrintLanguage(hospitalLanguage);
    const { data: ord } = await supabase
      .from("lab_orders")
      .select("id, patient_id, walk_in_name, walk_in_age, walk_in_sex, created_at")
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!ord) notFound();

    const [{ data: patient }, { data: items }, { data: tests }] = await Promise.all([
      ord.patient_id
        ? supabase
            .from("patients")
            .select("mrn, full_name, age_years, sex")
            .eq("id", ord.patient_id)
            .single()
        : Promise.resolve({ data: null }),
      supabase
        .from("lab_order_items")
        .select("test_id, result, status, result_by, result_at")
        .eq("lab_order_id", ord.id)
        .eq("hospital_id", ctx.hospitalId),
      supabase
        .from("lab_tests")
        .select("id, name, category, unit, normal_range")
        .eq("hospital_id", ctx.hospitalId),
    ]);

    const testMap = new Map((tests ?? []).map((test) => [test.id, test]));
    const resultByIds = [
      ...new Set((items ?? []).map((item) => item.result_by).filter(Boolean)),
    ] as string[];
    const { data: resultByProfiles } =
      resultByIds.length > 0
        ? await admin
            .from("profiles")
            .select("user_id, full_name")
            .eq("hospital_id", ctx.hospitalId)
            .in("user_id", resultByIds)
        : { data: [] };
    const resultByName = new Map(
      (resultByProfiles ?? []).map((profile) => [profile.user_id, profile.full_name]),
    );
    const technicianNames = resultByIds
      .map((userId) => resultByName.get(userId))
      .filter((name): name is string => Boolean(name));
    const latestResultAt = (items ?? [])
      .map((item) => item.result_at)
      .filter((value): value is string => Boolean(value))
      .sort((a, b) => b.localeCompare(a))[0];
    const sexLabel =
      (patient?.sex ?? ord.walk_in_sex) === "male"
        ? t("male")
        : (patient?.sex ?? ord.walk_in_sex) === "female"
          ? t("female")
          : patient?.sex ?? ord.walk_in_sex;

    body = (
      <div dir={rtl ? "rtl" : "ltr"} className="space-y-4">
        <div className="text-base font-bold">{t("labReport")}</div>
        <div className="grid grid-cols-2 gap-2 border-b border-black pb-2 text-xs">
          <div>
            {t("patient")}: <strong>{patient?.full_name ?? ord.walk_in_name}</strong> (
            {patient?.mrn ?? t("walkIn")})
          </div>
          <div>
            {t("age")}/{t("sex")}: {patient?.age_years ?? ord.walk_in_age}y / {sexLabel}
          </div>
          <div>
            {t("date")}: {formatTimestampForDisplay(ord.created_at, timeZone, calendar)}
          </div>
          {technicianNames.length > 0 ? (
            <div>
              {t("technician")}: <strong>{technicianNames.join(", ")}</strong>
            </div>
          ) : null}
          {latestResultAt ? (
            <div>
              {t("resultDate")}:{" "}
              <strong>{formatTimestampForDisplay(latestResultAt, timeZone, calendar)}</strong>
            </div>
          ) : null}
        </div>

        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-black text-start">
              <th className="py-1.5 text-start">{t("test")}</th>
              <th className="py-1.5 text-start">{t("result")}</th>
              <th className="py-1.5 text-start">{t("unit")}</th>
              <th className="py-1.5 text-start">{t("normalRange")}</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((i, idx) => {
              const test = testMap.get(i.test_id);
              return (
                <tr key={idx} className="border-b border-gray-300">
                  <td className="py-1.5 font-medium">{test?.name}</td>
                  <td className="py-1.5 font-bold">{i.result || i.status}</td>
                  <td className="py-1.5">{test?.unit || "—"}</td>
                  <td className="py-1.5">{test?.normal_range || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  } else if (type === "test-request") {
    const t = (key: Parameters<typeof printLabel>[1]) => printLabel(hospitalLanguage, key);
    const rtl = isRtlPrintLanguage(hospitalLanguage);
    const { data: ord } = await supabase
      .from("lab_orders")
      .select(
        "id, patient_id, doctor_id, walk_in_name, walk_in_age, walk_in_sex, invoice_id, created_at",
      )
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!ord) notFound();

    const [{ data: patient }, { data: items }, { data: tests }, { data: doc }, { data: inv }] =
      await Promise.all([
        ord.patient_id
          ? supabase
              .from("patients")
              .select("mrn, full_name, age_years, sex")
              .eq("id", ord.patient_id)
              .single()
          : Promise.resolve({ data: null }),
        supabase
          .from("lab_order_items")
          .select("test_id")
          .eq("lab_order_id", ord.id)
          .eq("hospital_id", ctx.hospitalId),
        supabase
          .from("lab_tests")
          .select("id, name, category")
          .eq("hospital_id", ctx.hospitalId),
        ord.doctor_id
          ? admin
              .from("profiles")
              .select("full_name")
              .eq("user_id", ord.doctor_id)
              .eq("hospital_id", ctx.hospitalId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        ord.invoice_id
          ? supabase
              .from("invoices")
              .select("bill_no, status")
              .eq("id", ord.invoice_id)
              .eq("hospital_id", ctx.hospitalId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

    const testMap = new Map((tests ?? []).map((test) => [test.id, test]));
    const sexLabel =
      (patient?.sex ?? ord.walk_in_sex) === "male"
        ? t("male")
        : (patient?.sex ?? ord.walk_in_sex) === "female"
          ? t("female")
          : patient?.sex ?? ord.walk_in_sex;

    body = (
      <div dir={rtl ? "rtl" : "ltr"} className="space-y-4 text-sm">
        <div className="font-bold text-base">{t("testRequest")}</div>
        <div className="grid grid-cols-2 gap-2 border-b border-black pb-2 text-xs">
          <div>
            {t("patient")}: <strong>{patient?.full_name ?? ord.walk_in_name}</strong> (
            {patient?.mrn ?? t("walkIn")})
          </div>
          <div>
            {t("age")}/{t("sex")}: {patient?.age_years ?? ord.walk_in_age}y / {sexLabel}
          </div>
          <div>
            {t("doctor")}: {doc?.full_name ?? "—"}
          </div>
          <div>
            {t("date")}: {formatTimestampForDisplay(ord.created_at, timeZone, calendar)}
          </div>
          <div>
            {t("billNo")}: <strong className="font-mono">{inv?.bill_no ?? "—"}</strong>
          </div>
          <div>
            {t("billStatus")}: <strong>{inv?.status ?? "—"}</strong>
          </div>
        </div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-black text-start">
              <th className="py-1 text-start">#</th>
              <th className="py-1 text-start">{t("investigation")}</th>
              <th className="py-1 text-start">{t("category")}</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((i, idx) => {
              const test = testMap.get(i.test_id);
              return (
                <tr key={idx} className="border-b border-gray-300">
                  <td className="py-1">{idx + 1}</td>
                  <td className="py-1 font-medium">{test?.name ?? t("test")}</td>
                  <td className="py-1">{test?.category ?? "lab"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {inv && inv.status !== "paid" ? (
          <div className="border border-black p-2 text-center text-xs font-semibold">
            {t("payAtCashier")}
          </div>
        ) : null}
      </div>
    );
  } else if (type === "token") {
    const t = (key: Parameters<typeof printLabel>[1]) => printLabel(hospitalLanguage, key);
    const rtl = isRtlPrintLanguage(hospitalLanguage);
    const { data: appt } = await supabase
      .from("appointments")
      .select(
        "id, patient_id, doctor_id, department_id, visit_id, appointment_date, token_number, status, fee_minor",
      )
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!appt) notFound();

    const [{ data: patient }, { data: doc }, { data: dept }, { data: inv }] = await Promise.all([
      supabase.from("patients").select("mrn, full_name").eq("id", appt.patient_id).single(),
      admin
        .from("profiles")
        .select("full_name")
        .eq("user_id", appt.doctor_id)
        .eq("hospital_id", ctx.hospitalId)
        .maybeSingle(),
      appt.department_id
        ? supabase
            .from("departments")
            .select("name")
            .eq("id", appt.department_id)
            .eq("hospital_id", ctx.hospitalId)
            .single()
        : Promise.resolve({ data: null }),
      supabase
        .from("invoices")
        .select("bill_no, status")
        .eq("hospital_id", ctx.hospitalId)
        .eq("visit_id", appt.visit_id)
        .eq("category", "appointment")
        .maybeSingle(),
    ]);

    body = (
      <div dir={rtl ? "rtl" : "ltr"} className="space-y-4 text-sm">
        <div className="font-bold text-base">{t("token")}</div>
        <div className="border border-black py-4 text-center">
          <div className="text-xs uppercase tracking-wide">{t("tokenNumber")}</div>
          <div className="text-5xl font-extrabold">{appt.token_number}</div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            {t("patient")}: <strong>{patient?.full_name}</strong> ({patient?.mrn})
          </div>
          <div>
            {t("status")}: <strong>{appt.status}</strong>
          </div>
          <div>
            {t("doctor")}: {doc?.full_name ?? t("doctor")}
          </div>
          <div>
            {t("department")}: {dept?.name ?? "—"}
          </div>
          <div>
            {t("date")}: {formatIsoDateForDisplay(appt.appointment_date, timeZone, calendar)}
          </div>
          <div>
            {t("fee")}: {appt.fee_minor} AFN
          </div>
          <div>
            {t("billNo")}: <strong className="font-mono">{inv?.bill_no ?? "—"}</strong>
          </div>
          <div>
            {t("billStatus")}: <strong>{inv?.status ?? "—"}</strong>
          </div>
        </div>
        <div className="border border-black p-2 text-center text-xs font-semibold">
          {t("keepToken")}
        </div>
      </div>
    );
  } else if (type === "walkin" || type === "lab-walkin") {
    const t = (key: Parameters<typeof printLabel>[1]) => printLabel(hospitalLanguage, key);
    const rtl = isRtlPrintLanguage(hospitalLanguage);
    let walkInName = "";
    let invoiceId = "";
    if (type === "walkin") {
      const { data: sale } = await supabase
        .from("pharmacy_sales")
        .select("id, walk_in_name, invoice_id")
        .eq("id", id)
        .eq("hospital_id", ctx.hospitalId)
        .maybeSingle();
      if (!sale || !sale.invoice_id) notFound();
      walkInName = sale.walk_in_name;
      invoiceId = sale.invoice_id;
    } else {
      const { data: labOrder } = await supabase
        .from("lab_orders")
        .select("id, walk_in_name, invoice_id")
        .eq("id", id)
        .eq("hospital_id", ctx.hospitalId)
        .maybeSingle();
      if (!labOrder || !labOrder.invoice_id) notFound();
      walkInName = labOrder.walk_in_name;
      invoiceId = labOrder.invoice_id;
    }

    const [{ data: inv }, { data: lines }] = await Promise.all([
      supabase
        .from("invoices")
        .select("bill_no, total_minor, status")
        .eq("id", invoiceId)
        .eq("hospital_id", ctx.hospitalId)
        .single(),
      supabase
        .from("invoice_lines")
        .select("description, quantity, line_total_minor")
        .eq("invoice_id", invoiceId)
        .eq("hospital_id", ctx.hospitalId),
    ]);

    body = (
      <WalkInSlip
        lang={hospitalLanguage}
        rtl={rtl}
        title={t("walkInSlip")}
        billNo={inv?.bill_no ?? ""}
        customer={walkInName}
        totalMinor={inv?.total_minor ?? 0}
        status={inv?.status ?? ""}
        lines={lines ?? []}
      />
    );
  } else if (type === "receipt") {
    const t = (key: Parameters<typeof printLabel>[1]) => printLabel(hospitalLanguage, key);
    const rtl = isRtlPrintLanguage(hospitalLanguage);
    const { data: inv } = await supabase
      .from("invoices")
      .select(
        "id, bill_no, walk_in_name, patient_id, total_minor, discount_minor, paid_minor, status",
      )
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!inv) notFound();

    const [{ data: lines }, { data: patient }] = await Promise.all([
      supabase
        .from("invoice_lines")
        .select("description, quantity, line_total_minor")
        .eq("invoice_id", inv.id)
        .eq("hospital_id", ctx.hospitalId),
      inv.patient_id
        ? supabase
            .from("patients")
            .select("mrn, full_name")
            .eq("id", inv.patient_id)
            .single()
        : Promise.resolve({ data: null }),
    ]);

    const balance = Math.max(0, inv.total_minor - inv.discount_minor - inv.paid_minor);

    body = (
      <div dir={rtl ? "rtl" : "ltr"} className="space-y-3 text-sm">
        <div className="font-bold text-base">{t("receipt")}</div>
        <div className="text-xs">
          {t("billNo")}: <strong className="font-mono">{inv.bill_no}</strong> ·{" "}
          {patient ? `${patient.full_name} (${patient.mrn})` : inv.walk_in_name}
        </div>
        <div className="border-t border-b border-black py-2 space-y-1 text-xs">
          {(lines ?? []).map((line, idx) => (
            <div key={idx} className="flex justify-between">
              <span>
                {line.description} × {line.quantity}
              </span>
              <span>{line.line_total_minor} AFN</span>
            </div>
          ))}
        </div>
        <div className="text-xs space-y-1">
          <div className="flex justify-between">
            <span>{t("total")}</span>
            <span>{inv.total_minor} AFN</span>
          </div>
          {inv.discount_minor > 0 ? (
            <div className="flex justify-between">
              <span>{t("discount")}</span>
              <span>-{inv.discount_minor} AFN</span>
            </div>
          ) : null}
          <div className="flex justify-between font-bold">
            <span>{t("paid")}</span>
            <span>{inv.paid_minor} AFN</span>
          </div>
          <div className="flex justify-between">
            <span>{t("balance")}</span>
            <span>{balance} AFN</span>
          </div>
        </div>
      </div>
    );
  } else if (type === "clearance") {
    const t = (key: Parameters<typeof printLabel>[1]) => printLabel(hospitalLanguage, key);
    const rtl = isRtlPrintLanguage(hospitalLanguage);
    const { data: visit } = await supabase
      .from("visits")
      .select("id, patient_id, type, status, opened_at")
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!visit) notFound();

    const [{ data: patient }, { data: bills }] = await Promise.all([
      supabase.from("patients").select("mrn, full_name").eq("id", visit.patient_id).single(),
      supabase
        .from("invoices")
        .select("bill_no, category, total_minor, discount_minor, paid_minor, status")
        .eq("visit_id", visit.id)
        .eq("hospital_id", ctx.hospitalId)
        .neq("status", "cancelled"),
    ]);

    const totalBilled = (bills ?? []).reduce((sum, b) => sum + b.total_minor - b.discount_minor, 0);
    const totalPaid = (bills ?? []).reduce((sum, b) => sum + b.paid_minor, 0);

    body = (
      <div dir={rtl ? "rtl" : "ltr"} className="space-y-4 text-sm">
        <div className="font-bold text-base">{t("clearanceSlip")}</div>
        <div className="text-xs">
          {t("patient")}: <strong>{patient?.full_name}</strong> ({patient?.mrn}) · {t("visit")}:{" "}
          {visit.type.toUpperCase()} ({visit.status}) · {t("date")}:{" "}
          {formatTimestampForDisplay(visit.opened_at, timeZone, calendar)}
        </div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-black text-start">
              <th className="py-1 text-start">{t("bill")}</th>
              <th className="py-1 text-start">{t("category")}</th>
              <th className="py-1 text-start">{t("net")}</th>
              <th className="py-1 text-start">{t("paid")}</th>
              <th className="py-1 text-start">{t("status")}</th>
            </tr>
          </thead>
          <tbody>
            {(bills ?? []).map((bill, idx) => (
              <tr key={idx} className="border-b border-gray-300">
                <td className="py-1 font-mono">{bill.bill_no}</td>
                <td className="py-1">{bill.category}</td>
                <td className="py-1">{bill.total_minor - bill.discount_minor} AFN</td>
                <td className="py-1">{bill.paid_minor} AFN</td>
                <td className="py-1">{bill.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-between font-bold text-xs">
          <span>
            {t("total")}: {totalBilled} AFN
          </span>
          <span>
            {t("paid")}: {totalPaid} AFN
          </span>
          <span>
            {t("balance")}: {Math.max(0, totalBilled - totalPaid)} AFN
          </span>
        </div>
        <div className="border border-black p-4 text-center text-xs mt-4">{t("cashierStamp")}</div>
      </div>
    );
  } else {
    notFound();
  }

  const contentWidth = paperSize === "A5" ? "148mm" : "210mm";

  return (
    <div className="min-h-screen bg-white text-black p-6 mx-auto" style={{ maxWidth: contentWidth }}>
      <style>{`@media print { @page { size: ${paperSize}; margin: 10mm; } }`}</style>
      <PrintButton />
      <div className={`border border-black ${paperSize === "A5" ? "p-4 text-[11px]" : "p-6"}`}>
        {header}
        {body}
      </div>
    </div>
  );
}

function WalkInSlip({
  lang,
  rtl,
  title,
  billNo,
  customer,
  totalMinor,
  status,
  lines,
}: {
  lang: PrintLanguage;
  rtl: boolean;
  title: string;
  billNo: string;
  customer: string;
  totalMinor: number;
  status: string;
  lines: Array<{ description: string; quantity: number; line_total_minor: number }>;
}) {
  const t = (key: Parameters<typeof printLabel>[1]) => printLabel(lang, key);
  return (
    <div dir={rtl ? "rtl" : "ltr"} className="space-y-3 text-sm">
      <div className="font-bold text-base">{title}</div>
      <div>
        {t("billNo")}: <strong className="font-mono">{billNo}</strong> · {t("customer")}:{" "}
        <strong>{customer}</strong>
      </div>
      <div className="border-t border-b border-black py-2 space-y-1 text-xs">
        {lines.map((line, idx) => (
          <div key={idx} className="flex justify-between">
            <span>
              {line.description} × {line.quantity}
            </span>
            <span>{line.line_total_minor} AFN</span>
          </div>
        ))}
      </div>
      <div className="flex justify-between font-bold">
        <span>{t("total")}</span>
        <span>{totalMinor} AFN</span>
      </div>
      <div className="border border-black p-2 text-center text-xs font-semibold">
        {t("payAtCashier")} ({status})
      </div>
    </div>
  );
}
