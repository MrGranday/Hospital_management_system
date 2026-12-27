import { notFound, redirect } from "next/navigation";

import { PrintButton } from "@/components/shared/PrintButton";
import {
  formatIsoDateForDisplay,
  formatTimestampForDisplay,
  todayInTimeZone,
} from "@/lib/time/hospital-time";
import { getAuthContext } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server";

export const dynamic = "force-dynamic";

export default async function PrintTemplatePage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.hospitalId) redirect("/login");

  const { type, id } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: hospital } = await supabase
    .from("hospitals")
    .select("name_en, name_local, address, phones, timezone")
    .eq("id", ctx.hospitalId)
    .single();
  const timeZone = hospital?.timezone ?? undefined;

  const header = (
    <div className="border-b-2 border-black pb-3 mb-4 flex justify-between items-start gap-4">
      <div>
        <div className="text-lg font-bold">{hospital?.name_en ?? "Hospital"}</div>
        <div className="text-xs">{hospital?.address}</div>
        <div className="text-xs">{(hospital?.phones ?? []).join(" | ")}</div>
      </div>
      <div dir="rtl" className="text-right">
        <div className="text-lg font-bold">{hospital?.name_local || hospital?.name_en}</div>
        <div className="text-xs">
          {formatIsoDateForDisplay(todayInTimeZone(timeZone), timeZone)}
        </div>
      </div>
    </div>
  );

  let body: React.ReactNode = null;

  if (type === "prescription") {
    const { data: rx } = await supabase
      .from("prescriptions")
      .select("id, visit_id, patient_id, doctor_id, created_at")
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!rx) notFound();

    const [{ data: patient }, { data: checkup }, { data: items }, { data: doc }, { data: docProf }] =
      await Promise.all([
        supabase
          .from("patients")
          .select("mrn, full_name, father_name, age_years, sex")
          .eq("id", rx.patient_id)
          .single(),
        supabase
          .from("checkups")
          .select("complaint, examination, diagnosis, plan")
          .eq("visit_id", rx.visit_id)
          .maybeSingle(),
        supabase
          .from("prescription_items")
          .select("medicine_name, dose, frequency, days, quantity, instruction")
          .eq("prescription_id", rx.id),
        supabase.from("profiles").select("full_name").eq("user_id", rx.doctor_id).single(),
        supabase
          .from("doctor_profiles")
          .select("prescription_header, prescription_footer")
          .eq("user_id", rx.doctor_id)
          .eq("hospital_id", ctx.hospitalId)
          .maybeSingle(),
      ]);

    body = (
      <div className="space-y-4">
        <div className="border-b border-black pb-2 text-sm flex justify-between">
          <div>
            <strong>{doc?.full_name}</strong>
            {docProf?.prescription_header ? (
              <div className="text-xs">{docProf.prescription_header}</div>
            ) : null}
          </div>
          <div className="text-xs">{formatTimestampForDisplay(rx.created_at, timeZone)}</div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-black pb-2 text-xs">
          <div>
            Patient: <strong>{patient?.full_name}</strong> | Father: {patient?.father_name || "—"}
          </div>
          <div>
            ID: <strong>{patient?.mrn}</strong> | Age/Sex: {patient?.age_years}y / {patient?.sex}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 min-h-[260px]">
          <div className="col-span-1 border-r border-black pr-3 text-xs space-y-2">
            <div>
              <strong>C/O:</strong> {checkup?.complaint || "—"}
            </div>
            <div>
              <strong>Exam / Vitals:</strong> {checkup?.examination || "—"}
            </div>
            <div>
              <strong>Diagnosis:</strong> {checkup?.diagnosis || "—"}
            </div>
          </div>
          <div className="col-span-2 text-sm space-y-2">
            <div className="font-bold">Rx</div>
            {(items ?? []).map((item, idx) => (
              <div key={idx} className="border-b border-dotted border-gray-400 pb-1.5">
                <div className="font-semibold">
                  {idx + 1}. {item.medicine_name}
                </div>
                <div className="text-xs">
                  {item.dose} — {item.frequency} — {item.days} days (Qty: {item.quantity}) ·{" "}
                  {item.instruction}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-black pt-3 flex justify-between text-xs">
          <div>
            <strong>Advice:</strong> {checkup?.plan || docProf?.prescription_footer || "—"}
          </div>
          <div className="text-right">
            <div>Signature & Stamp</div>
            <div className="mt-6 border-t border-black w-32" />
          </div>
        </div>
      </div>
    );
  } else if (type === "lab") {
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
        .select("test_id, result, status")
        .eq("lab_order_id", ord.id),
      supabase
        .from("lab_tests")
        .select("id, name, category, unit, normal_range")
        .eq("hospital_id", ctx.hospitalId),
    ]);

    const testMap = new Map((tests ?? []).map((t) => [t.id, t]));

    body = (
      <div className="space-y-4">
        <div className="text-base font-bold">Lab & Radiology Report</div>
        <div className="grid grid-cols-2 gap-2 border-b border-black pb-2 text-xs">
          <div>
            Name: <strong>{patient?.full_name ?? ord.walk_in_name}</strong> (
            {patient?.mrn ?? "Walk-in"})
          </div>
          <div>
            Age/Sex: {patient?.age_years ?? ord.walk_in_age}y /{" "}
            {patient?.sex ?? ord.walk_in_sex}
          </div>
        </div>

        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-black text-left">
              <th className="py-1.5">Test</th>
              <th className="py-1.5">Result</th>
              <th className="py-1.5">Unit</th>
              <th className="py-1.5">Normal Range</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((i, idx) => {
              const t = testMap.get(i.test_id);
              return (
                <tr key={idx} className="border-b border-gray-300">
                  <td className="py-1.5 font-medium">{t?.name}</td>
                  <td className="py-1.5 font-bold">{i.result || i.status}</td>
                  <td className="py-1.5">{t?.unit || "—"}</td>
                  <td className="py-1.5">{t?.normal_range || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  } else if (type === "test-request") {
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
          .eq("lab_order_id", ord.id),
        supabase
          .from("lab_tests")
          .select("id, name, category")
          .eq("hospital_id", ctx.hospitalId),
        ord.doctor_id
          ? supabase
              .from("profiles")
              .select("full_name")
              .eq("user_id", ord.doctor_id)
              .single()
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

    const testMap = new Map((tests ?? []).map((t) => [t.id, t]));

    body = (
      <div className="space-y-4 text-sm">
        <div className="font-bold text-base">Test Request Slip / برگه درخواست آزمایش</div>
        <div className="grid grid-cols-2 gap-2 border-b border-black pb-2 text-xs">
          <div>
            Name: <strong>{patient?.full_name ?? ord.walk_in_name}</strong> (
            {patient?.mrn ?? "Walk-in"})
          </div>
          <div>
            Age/Sex: {patient?.age_years ?? ord.walk_in_age}y /{" "}
            {patient?.sex ?? ord.walk_in_sex}
          </div>
          <div>Doctor: {doc?.full_name ?? "—"}</div>
          <div>Date: {formatTimestampForDisplay(ord.created_at, timeZone)}</div>
          <div>
            Bill No: <strong className="font-mono">{inv?.bill_no ?? "—"}</strong>
          </div>
          <div>
            Bill Status: <strong>{inv?.status ?? "—"}</strong>
          </div>
        </div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-black text-left">
              <th className="py-1">#</th>
              <th className="py-1">Test / Investigation</th>
              <th className="py-1">Category</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((i, idx) => {
              const t = testMap.get(i.test_id);
              return (
                <tr key={idx} className="border-b border-gray-300">
                  <td className="py-1">{idx + 1}</td>
                  <td className="py-1 font-medium">{t?.name ?? "Test"}</td>
                  <td className="py-1">{t?.category ?? "lab"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {inv && inv.status !== "paid" ? (
          <div className="border border-black p-2 text-center text-xs font-semibold">
            Please pay at cashier before sample collection / قبل از نمونه‌گیری در صندوق پرداخت کنید
          </div>
        ) : null}
      </div>
    );
  } else if (type === "token") {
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
      supabase
        .from("patients")
        .select("mrn, full_name")
        .eq("id", appt.patient_id)
        .single(),
      supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", appt.doctor_id)
        .single(),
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
      <div className="space-y-4 text-sm">
        <div className="font-bold text-base">Appointment Token / نوبت</div>
        <div className="border border-black py-4 text-center">
          <div className="text-xs uppercase tracking-wide">Token Number</div>
          <div className="text-5xl font-extrabold">{appt.token_number}</div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            Patient: <strong>{patient?.full_name}</strong> ({patient?.mrn})
          </div>
          <div>Status: <strong>{appt.status}</strong></div>
          <div>Doctor: {doc?.full_name ?? "Doctor"}</div>
          <div>Department: {dept?.name ?? "—"}</div>
          <div>Date: {formatIsoDateForDisplay(appt.appointment_date, timeZone)}</div>
          <div>Fee: {appt.fee_minor} AFN</div>
          <div>
            Bill No: <strong className="font-mono">{inv?.bill_no ?? "—"}</strong>
          </div>
          <div>
            Bill Status: <strong>{inv?.status ?? "—"}</strong>
          </div>
        </div>
        <div className="border border-black p-2 text-center text-xs font-semibold">
          Please keep this token and pay the consultation fee at cashier.
        </div>
      </div>
    );
  } else if (type === "walkin" || type === "lab-walkin") {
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
        title="Walk-in Slip / بل سرپایی"
        billNo={inv?.bill_no ?? ""}
        customer={walkInName}
        totalMinor={inv?.total_minor ?? 0}
        status={inv?.status ?? ""}
        lines={lines ?? []}
      />
    );
  } else if (type === "receipt") {
    const { data: inv } = await supabase
      .from("invoices")
      .select("id, bill_no, walk_in_name, patient_id, total_minor, discount_minor, paid_minor, status")
      .eq("id", id)
      .eq("hospital_id", ctx.hospitalId)
      .maybeSingle();
    if (!inv) notFound();

    const [{ data: lines }, { data: patient }] = await Promise.all([
      supabase
        .from("invoice_lines")
        .select("description, quantity, line_total_minor")
        .eq("invoice_id", inv.id),
      inv.patient_id
        ? supabase.from("patients").select("mrn, full_name").eq("id", inv.patient_id).single()
        : Promise.resolve({ data: null }),
    ]);

    const balance = Math.max(0, inv.total_minor - inv.discount_minor - inv.paid_minor);

    body = (
      <div className="space-y-3 text-sm">
        <div className="font-bold text-base">Payment Receipt / رسید پرداخت</div>
        <div className="text-xs">
          Bill No: <strong className="font-mono">{inv.bill_no}</strong> ·{" "}
          {patient ? `${patient.full_name} (${patient.mrn})` : inv.walk_in_name}
        </div>
        <div className="border-t border-b border-black py-2 space-y-1 text-xs">
          {(lines ?? []).map((l, idx) => (
            <div key={idx} className="flex justify-between">
              <span>
                {l.description} × {l.quantity}
              </span>
              <span>{l.line_total_minor} AFN</span>
            </div>
          ))}
        </div>
        <div className="text-xs space-y-1">
          <div className="flex justify-between">
            <span>Total</span>
            <span>{inv.total_minor} AFN</span>
          </div>
          {inv.discount_minor > 0 ? (
            <div className="flex justify-between">
              <span>Discount</span>
              <span>-{inv.discount_minor} AFN</span>
            </div>
          ) : null}
          <div className="flex justify-between font-bold">
            <span>Paid</span>
            <span>{inv.paid_minor} AFN</span>
          </div>
          <div className="flex justify-between">
            <span>Balance</span>
            <span>{balance} AFN</span>
          </div>
        </div>
      </div>
    );
  } else if (type === "clearance") {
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
        .neq("status", "cancelled"),
    ]);

    const totalBilled = (bills ?? []).reduce((s, b) => s + b.total_minor - b.discount_minor, 0);
    const totalPaid = (bills ?? []).reduce((s, b) => s + b.paid_minor, 0);

    body = (
      <div className="space-y-4 text-sm">
        <div className="font-bold text-base">Clearance Slip / برگه تصفیه حساب</div>
        <div className="text-xs">
          Patient: <strong>{patient?.full_name}</strong> ({patient?.mrn}) · Visit:{" "}
          {visit.type.toUpperCase()} ({visit.status})
        </div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-black text-left">
              <th className="py-1">Bill</th>
              <th className="py-1">Category</th>
              <th className="py-1">Net</th>
              <th className="py-1">Paid</th>
              <th className="py-1">Status</th>
            </tr>
          </thead>
          <tbody>
            {(bills ?? []).map((b, idx) => (
              <tr key={idx} className="border-b border-gray-300">
                <td className="py-1 font-mono">{b.bill_no}</td>
                <td className="py-1">{b.category}</td>
                <td className="py-1">{b.total_minor - b.discount_minor} AFN</td>
                <td className="py-1">{b.paid_minor} AFN</td>
                <td className="py-1">{b.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-between font-bold text-xs">
          <span>Total: {totalBilled} AFN</span>
          <span>Paid: {totalPaid} AFN</span>
          <span>Balance: {Math.max(0, totalBilled - totalPaid)} AFN</span>
        </div>
        <div className="border border-black p-4 text-center text-xs mt-4">
          Cashier Stamp / مهر صندوق
        </div>
      </div>
    );
  } else {
    notFound();
  }

  return (
    <div className="min-h-screen bg-white text-black p-6 max-w-2xl mx-auto">
      <PrintButton />
      <div className="border border-black p-6">
        {header}
        {body}
      </div>
    </div>
  );
}

function WalkInSlip({
  title,
  billNo,
  customer,
  totalMinor,
  status,
  lines,
}: {
  title: string;
  billNo: string;
  customer: string;
  totalMinor: number;
  status: string;
  lines: Array<{ description: string; quantity: number; line_total_minor: number }>;
}) {
  return (
    <div className="space-y-3 text-sm">
      <div className="font-bold text-base">{title}</div>
      <div>
        Bill No: <strong className="font-mono">{billNo}</strong> · Customer:{" "}
        <strong>{customer}</strong>
      </div>
      <div className="border-t border-b border-black py-2 space-y-1 text-xs">
        {lines.map((l, idx) => (
          <div key={idx} className="flex justify-between">
            <span>
              {l.description} × {l.quantity}
            </span>
            <span>{l.line_total_minor} AFN</span>
          </div>
        ))}
      </div>
      <div className="flex justify-between font-bold">
        <span>Total</span>
        <span>{totalMinor} AFN</span>
      </div>
      <div className="border border-black p-2 text-center text-xs font-semibold">
        Please pay at cashier / لطفاً در صندوق پرداخت نمایید ({status})
      </div>
    </div>
  );
}
