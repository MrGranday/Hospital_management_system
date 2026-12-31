"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type { DoctorQueueSummary, RoleDashboardData } from "@/server/hospital/dashboard";

const SOURCE_LABELS: Record<string, string> = {
  appointment: "Appointments",
  pharmacy_patient: "Pharmacy (patient)",
  pharmacy_walkin: "Pharmacy (walk-in)",
  lab_patient: "Lab (patient)",
  lab_walkin: "Lab (walk-in)",
  bed_stay: "Bed Stay",
  other: "Other",
};

type DecisionTone = "now" | "waiting" | "clear";

type Decision = {
  key: string;
  owner: string;
  title: string;
  detail: string;
  value?: string;
  href?: string;
  action?: string;
  tone: DecisionTone;
};

type Fact = {
  label: string;
  value: string;
  tone?: "default" | "good" | "attention";
};

function formatAfn(amountMinor: number): string {
  return `${amountMinor.toLocaleString()} AFN`;
}

function toneDot(tone: DecisionTone): string {
  if (tone === "now") return "bg-[#B45309]";
  if (tone === "clear") return "bg-[#15803D]";
  return "bg-[#7B8B91]";
}

function roleIntro(role: string): string {
  switch (role) {
    case "hospital_admin":
      return "Every desk, one view. Start with what needs a decision today.";
    case "receptionist":
      return "Patients and appointments for today, with each doctor's queue in one place.";
    case "doctor":
      return "Your paid OPD queue and the patients waiting across the clinic.";
    case "cashier":
      return "Bills to collect, money taken today, and what is still owed.";
    case "pharmacist":
      return "Prescriptions to hand over, items waiting on payment, and new work.";
    case "lab_technician":
      return "Orders to process, tests in progress, and results ready to print.";
    case "ward_staff":
      return "Beds in use, beds free, and stays that need a decision.";
    case "finance_manager":
      return "Today's income, spending, net, and outstanding bills.";
    default:
      return "Today's summary and next actions for your desk.";
  }
}

function primaryAction(role: string, data: RoleDashboardData): { href: string; label: string } | null {
  switch (role) {
    case "hospital_admin":
      return data.unpaidBillsCount > 0
        ? { href: "/app/cashier", label: "Collect open bills" }
        : { href: "/app/patients", label: "View patients" };
    case "receptionist":
      return { href: "/app/patients", label: "Search / Register Patient" };
    case "doctor":
      return { href: "/app/opd", label: "Open Doctor OPD" };
    case "cashier":
      return { href: "/app/cashier", label: "Open Cashier Desk" };
    case "pharmacist":
      return { href: "/app/pharmacy", label: "Open Pharmacy" };
    case "lab_technician":
      return { href: "/app/lab", label: "Open Lab & Radiology" };
    case "ward_staff":
      return data.hasIpd ? { href: "/app/ipd", label: "Open Bed Board" } : null;
    case "finance_manager":
      return { href: "/app/finance", label: "Open Finance Report" };
    default:
      return null;
  }
}

function secondaryAction(role: string, data: RoleDashboardData): { href: string; label: string } | null {
  if (role === "receptionist") {
    return { href: "/app/appointments", label: "Book Appointment" };
  }
  if (role === "hospital_admin" && data.unpaidBillsCount > 0) {
    return { href: "/app/finance", label: "Open finance" };
  }
  return null;
}

function buildDecisions(data: RoleDashboardData): Decision[] {
  const { role } = data;

  if (role === "hospital_admin") {
    const decisions: Decision[] = [
      {
        key: "bills",
        owner: "Cashier",
        title:
          data.unpaidBillsCount > 0
            ? `${data.unpaidBillsCount} open bill${data.unpaidBillsCount === 1 ? "" : "s"} waiting for payment`
            : "No open bills waiting",
        detail:
          data.unpaidBillsCount > 0
            ? "Collect or review unpaid and partial bills before they leave the cashier queue."
            : "Every bill raised so far is cleared. New charges appear here automatically.",
        value:
          data.unpaidBillsCount > 0
            ? `${data.unpaidBillsCount} · ${formatAfn(data.outstandingMinor)}`
            : formatAfn(0),
        href: "/app/cashier",
        action: "Open cashier",
        tone: data.unpaidBillsCount > 0 ? "now" : "clear",
      },
      {
        key: "finance",
        owner: "Finance",
        title: "Today's collections and spending",
        detail: "Income, expenses, and medicine purchases are tracked separately for review.",
        value: formatAfn(data.todayIncomeMinor),
        href: "/app/finance",
        action: "Open finance",
        tone: "waiting",
      },
      {
        key: "patients",
        owner: "Reception",
        title: `${data.todayPatientsCount} patient${data.todayPatientsCount === 1 ? "" : "s"} opened today`,
        detail: "Check registration, appointments, and who is waiting in each doctor's queue.",
        href: "/app/appointments",
        action: "View appointments",
        tone: "waiting",
      },
    ];

    if (data.hasIpd) {
      decisions.push({
        key: "beds",
        owner: "Wards",
        title: `${data.occupiedBedsCount} of ${data.totalBedsCount} beds occupied`,
        detail: "Admit to a free bed and clear the stay bill before discharge releases it.",
        value: `${data.freeBedsCount} free`,
        href: "/app/ipd",
        action: "Open bed board",
        tone: data.occupiedBedsCount > 0 ? "waiting" : "clear",
      });
    }

    decisions.push(
      {
        key: "staff",
        owner: "Administration",
        title: "Staff accounts and hospital setup",
        detail: "Manage staff roles, departments, doctors, wards, and hospital defaults.",
        href: "/app/staff",
        action: "Open staff",
        tone: "waiting",
      },
      {
        key: "audit",
        owner: "Activity log",
        title: "See who did what today",
        detail: "Filter changes by staff member, module, action, or date.",
        href: "/app/activity-log",
        action: "Open activity log",
        tone: "waiting",
      },
    );
    return decisions;
  }

  if (role === "receptionist") {
    return [
      {
        key: "appointments",
        owner: "Reception",
        title:
          data.todayAppointmentsCount > 0
            ? `${data.todayAppointmentsCount} appointment${data.todayAppointmentsCount === 1 ? "" : "s"} on today's list`
            : "No appointments booked for today yet",
        detail:
          data.todayAppointmentsCount > 0
            ? "Check patients in, print tokens and walk-in slips, and keep each queue moving."
            : "Book the next visit or register a walk-in patient to start the day's list.",
        href: "/app/appointments",
        action: "Open appointments",
        tone: data.todayAppointmentsCount > 0 ? "now" : "clear",
      },
      {
        key: "register",
        owner: "Front desk",
        title: "Search before registering a patient",
        detail:
          "Find by name, phone, or patient ID first to avoid a duplicate record. New MRNs are issued automatically.",
        href: "/app/patients",
        action: "Search / register patient",
        tone: "now",
      },
    ];
  }

  if (role === "doctor") {
    const decisions: Decision[] = [
      {
        key: "my-queue",
        owner: "Doctor OPD",
        title:
          data.myQueueCount > 0
            ? `${data.myQueueCount} patient${data.myQueueCount === 1 ? "" : "s"} waiting for you`
            : "No paid patients in your queue yet",
        detail:
          data.myQueueCount > 0
            ? "Paid consultations appear in token order. Open the next visit to write notes and orders."
            : "A patient appears here once reception checks them in and the cashier clears the fee.",
        href: "/app/opd",
        action: "Open Doctor OPD",
        tone: data.myQueueCount > 0 ? "now" : "clear",
      },
      {
        key: "all-present",
        owner: "Clinic floor",
        title:
          data.allPresentCount > 0
            ? `${data.allPresentCount} paid patient${data.allPresentCount === 1 ? "" : "s"} present across OPD`
            : "No paid patients waiting anywhere in OPD",
        detail: "This counts checked-in patients whose consultation fee is cleared.",
        value: `${data.allPresentCount} total`,
        href: "/app/opd",
        action: "View OPD queue",
        tone: data.allPresentCount > 0 ? "waiting" : "clear",
      },
      {
        key: "documentation",
        owner: "Visit record",
        title: "Notes, prescriptions, and lab orders stay on one visit",
        detail: "Save the diagnosis first so the pharmacy and lab queues receive the right details.",
        href: "/app/opd",
        action: "Open visits",
        tone: "waiting",
      },
    ];
    return decisions;
  }

  if (role === "cashier") {
    const decisions: Decision[] = [
      {
        key: "unpaid",
        owner: "Cashier",
        title:
          data.unpaidBillsCount > 0
            ? `${data.unpaidBillsCount} bill${data.unpaidBillsCount === 1 ? "" : "s"} waiting for payment`
            : "No open bills waiting",
        detail:
          data.unpaidBillsCount > 0
            ? "Take full or partial payments and print the receipt. Do not release work until the bill moves."
            : "New appointment, lab, pharmacy, and bed bills appear here as soon as they are raised.",
        value: formatAfn(data.outstandingMinor),
        href: "/app/cashier",
        action: "Open cashier desk",
        tone: data.unpaidBillsCount > 0 ? "now" : "clear",
      },
      {
        key: "collected",
        owner: "Today",
        title: "Payments recorded today",
        detail: "Every payment is tied to a bill and a cashier. Receipts can be printed again.",
        value: formatAfn(data.todayIncomeMinor),
        href: "/app/cashier",
        action: "Open cashier desk",
        tone: "waiting",
      },
    ];
    return decisions;
  }

  if (role === "pharmacist") {
    const decisions: Decision[] = [];
    if (data.rxReadyCount > 0) {
      decisions.push({
        key: "ready",
        owner: "Pharmacy",
        title: `${data.rxReadyCount} prescription${data.rxReadyCount === 1 ? "" : "s"} ready to hand over`,
        detail: "Give the items and deduct stock at handover. The stock movement is linked to the patient.",
        value: `${data.rxReadyCount} ready`,
        href: "/app/pharmacy",
        action: "Open pharmacy",
        tone: "now",
      });
    }
    if (data.rxWaitingPaymentCount > 0) {
      decisions.push({
        key: "waiting-payment",
        owner: "Cashier",
        title: `${data.rxWaitingPaymentCount} waiting for payment`,
        detail: "Medicine cannot be handed over until the cashier clears the prescription bill.",
        value: `${data.rxWaitingPaymentCount} blocked`,
        href: "/app/pharmacy",
        action: "View in pharmacy",
        tone: "waiting",
      });
    }
    if (data.rxNewCount > 0) {
      decisions.push({
        key: "new",
        owner: "Prescriptions",
        title: `${data.rxNewCount} new prescription${data.rxNewCount === 1 ? "" : "s"} received`,
        detail: "Check the items and payment state before preparing anything for handover.",
        value: `${data.rxNewCount} new`,
        href: "/app/pharmacy",
        action: "Open pharmacy",
        tone: "now",
      });
    }
    if (decisions.length === 0) {
      decisions.push({
        key: "empty",
        owner: "Pharmacy",
        title: "No prescriptions in the pharmacy queue",
        detail: "New prescriptions from doctors appear here automatically.",
        href: "/app/pharmacy",
        action: "Open pharmacy",
        tone: "clear",
      });
    }
    return decisions;
  }

  if (role === "lab_technician") {
    const decisions: Decision[] = [];
    if (data.labDoneCount > 0) {
      decisions.push({
        key: "done",
        owner: "Lab",
        title: `${data.labDoneCount} result${data.labDoneCount === 1 ? "" : "s"} ready to print`,
        detail: "Reports print with the technician name and result date. Open the order to review or print.",
        value: `${data.labDoneCount} done`,
        href: "/app/lab",
        action: "Open lab",
        tone: "now",
      });
    }
    if (data.labInProgressCount > 0) {
      decisions.push({
        key: "in-progress",
        owner: "Lab bench",
        title: `${data.labInProgressCount} test${data.labInProgressCount === 1 ? "" : "s"} in progress`,
        detail: "Save each result against the order so the doctor and reception can see it is done.",
        value: `${data.labInProgressCount} open`,
        href: "/app/lab",
        action: "Open lab",
        tone: "now",
      });
    }
    if (data.labWaitingPaymentCount > 0) {
      decisions.push({
        key: "waiting-payment",
        owner: "Cashier",
        title: `${data.labWaitingPaymentCount} order${data.labWaitingPaymentCount === 1 ? "" : "s"} waiting for payment`,
        detail: "A lab order is released to this desk only after the cashier clears it.",
        value: `${data.labWaitingPaymentCount} blocked`,
        href: "/app/lab",
        action: "View in lab",
        tone: "waiting",
      });
    }
    if (data.labNewCount > 0) {
      decisions.push({
        key: "new",
        owner: "Orders",
        title: `${data.labNewCount} new lab order${data.labNewCount === 1 ? "" : "s"}`,
        detail: "Start the test, then mark it in progress until the result is ready to save.",
        value: `${data.labNewCount} new`,
        href: "/app/lab",
        action: "Open lab",
        tone: "now",
      });
    }
    if (decisions.length === 0) {
      decisions.push({
        key: "empty",
        owner: "Lab",
        title: "No lab work waiting",
        detail: "Released lab orders appear here once they are paid.",
        href: "/app/lab",
        action: "Open lab",
        tone: "clear",
      });
    }
    return decisions;
  }

  if (role === "ward_staff") {
    if (!data.hasIpd) {
      return [
        {
          key: "no-ipd",
          owner: "Wards",
          title: "Inpatient care is turned off for this hospital",
          detail: "Beds and admissions are not enabled. Ask the hospital administrator if wards are needed.",
          tone: "clear",
        },
      ];
    }
    const decisions: Decision[] = [
      {
        key: "free-beds",
        owner: "Bed board",
        title:
          data.freeBedsCount > 0
            ? `${data.freeBedsCount} bed${data.freeBedsCount === 1 ? "" : "s"} free for admission`
            : "No free beds right now",
        detail:
          data.freeBedsCount > 0
            ? "Admit the next patient to a free bed and keep ward notes on the same visit."
            : "Discharge cleared patients to release their beds before admitting anyone new.",
        href: "/app/ipd",
        action: "Open bed board",
        tone: data.freeBedsCount > 0 ? "now" : "waiting",
      },
    ];
    if (data.occupiedBedsCount > 0) {
      decisions.push({
        key: "occupied",
        owner: "Wards",
        title: `${data.occupiedBedsCount} bed${data.occupiedBedsCount === 1 ? "" : "s"} occupied`,
        detail: "Check that the stay bill is cleared before discharging a patient. Unpaid stays stay blocked.",
        value: `${data.occupiedBedsCount} / ${data.totalBedsCount}`,
        href: "/app/ipd",
        action: "Review inpatients",
        tone: "waiting",
      });
    }
    return decisions;
  }

  if (role === "finance_manager") {
    const finance = data.financeToday;
    if (!finance) {
      return [
        {
          key: "no-finance",
          owner: "Finance",
          title: "Today's finance summary is not available yet",
          detail: "Open the finance report to review income, expenses, and outstanding bills.",
          href: "/app/finance",
          action: "Open finance report",
          tone: "waiting",
        },
      ];
    }
    const decisions: Decision[] = [
      {
        key: "outstanding",
        owner: "Cashier",
        title:
          data.unpaidBillsCount > 0
            ? `${data.unpaidBillsCount} bill${data.unpaidBillsCount === 1 ? "" : "s"} still carrying a balance`
            : "No bills carrying a balance",
        detail:
          data.unpaidBillsCount > 0
            ? "Outstanding balances stay on the cashier desk until paid or cleared by an approved refund."
            : "All open bills are cleared for today.",
        value: formatAfn(finance.outstandingMinor),
        href: "/app/finance",
        action: "Review in finance",
        tone: data.unpaidBillsCount > 0 ? "now" : "clear",
      },
      {
        key: "expenses",
        owner: "Finance",
        title: "Spending recorded today",
        detail: `Includes medicine purchases of ${formatAfn(finance.totalMedicinePurchasesMinor)}. Expenses stay separate from income.`,
        value: formatAfn(finance.totalExpensesMinor),
        href: "/app/finance",
        action: "Open finance report",
        tone: "waiting",
      },
      {
        key: "refunds",
        owner: "Cashier",
        title:
          finance.totalRefundsMinor > 0
            ? `${formatAfn(finance.totalRefundsMinor)} refunded today`
            : "No refunds recorded today",
        detail: "Refunds are recorded against the bill with a reason and stay in the activity log.",
        href: "/app/finance",
        action: "Review refunds",
        tone: finance.totalRefundsMinor > 0 ? "waiting" : "clear",
      },
    ];
    return decisions;
  }

  return [
    {
      key: "fallback",
      owner: "Dashboard",
      title: "No actions assigned to this role",
      detail: "Use the navigation to open the pages available to your account.",
      tone: "clear",
    },
  ];
}

function buildFacts(data: RoleDashboardData): Fact[] {
  const { role } = data;
  if (role === "hospital_admin") {
    const facts: Fact[] = [
      { label: "Patients opened today", value: data.todayPatientsCount.toLocaleString() },
      { label: "Collected today", value: formatAfn(data.todayIncomeMinor), tone: "good" },
    ];
    if (data.hasIpd) {
      facts.push({ label: "Beds occupied", value: `${data.occupiedBedsCount} / ${data.totalBedsCount}` });
    }
    facts.push({
      label: "Outstanding money",
      value: formatAfn(data.outstandingMinor),
      tone: data.outstandingMinor > 0 ? "attention" : "default",
    });
    return facts;
  }
  if (role === "receptionist") {
    return [
      { label: "Appointments today", value: data.todayAppointmentsCount.toLocaleString() },
      {
        label: "Patients waiting for doctors",
        value: data.doctorQueues.reduce((sum, queue) => sum + queue.queueCount, 0).toLocaleString(),
        tone: "attention",
      },
    ];
  }
  if (role === "doctor") {
    return [
      { label: "My present patients", value: data.myQueueCount.toLocaleString(), tone: "good" },
      { label: "All present patients", value: data.allPresentCount.toLocaleString() },
    ];
  }
  if (role === "cashier") {
    return [
      { label: "Collected today", value: formatAfn(data.todayIncomeMinor), tone: "good" },
      {
        label: "Outstanding balance",
        value: formatAfn(data.outstandingMinor),
        tone: data.outstandingMinor > 0 ? "attention" : "default",
      },
      { label: "Unpaid bills", value: data.unpaidBillsCount.toLocaleString() },
    ];
  }
  if (role === "pharmacist") {
    return [
      { label: "New prescriptions", value: data.rxNewCount.toLocaleString() },
      {
        label: "Waiting for payment",
        value: data.rxWaitingPaymentCount.toLocaleString(),
        tone: data.rxWaitingPaymentCount > 0 ? "attention" : "default",
      },
      { label: "Ready to give", value: data.rxReadyCount.toLocaleString(), tone: "good" },
    ];
  }
  if (role === "lab_technician") {
    return [
      { label: "New orders", value: data.labNewCount.toLocaleString() },
      {
        label: "Waiting for payment",
        value: data.labWaitingPaymentCount.toLocaleString(),
        tone: data.labWaitingPaymentCount > 0 ? "attention" : "default",
      },
      { label: "In progress", value: data.labInProgressCount.toLocaleString() },
      { label: "Done", value: data.labDoneCount.toLocaleString(), tone: "good" },
    ];
  }
  if (role === "ward_staff" && data.hasIpd) {
    return [
      { label: "Occupied beds", value: `${data.occupiedBedsCount} / ${data.totalBedsCount}` },
      { label: "Free beds", value: data.freeBedsCount.toLocaleString(), tone: "good" },
    ];
  }
  if (role === "finance_manager" && data.financeToday) {
    return [
      {
        label: "Today's income",
        value: formatAfn(data.financeToday.totalIncomeMinor),
        tone: "good",
      },
      {
        label: "Today's expenses",
        value: formatAfn(data.financeToday.totalExpensesMinor),
        tone: data.financeToday.totalExpensesMinor > 0 ? "attention" : "default",
      },
      {
        label: "Net today",
        value: formatAfn(data.financeToday.netMinor),
        tone: data.financeToday.netMinor < 0 ? "attention" : "good",
      },
      {
        label: "Outstanding balance",
        value: formatAfn(data.financeToday.outstandingMinor),
        tone: data.financeToday.outstandingMinor > 0 ? "attention" : "default",
      },
    ];
  }
  return [];
}

function DecisionQueue({ decisions }: { decisions: Decision[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="border-b border-border px-4 py-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Next decisions</h2>
          <span className="text-xs text-muted-foreground">
            {decisions.length} item{decisions.length === 1 ? "" : "s"}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Grouped by the desk that needs to act next.
        </p>
      </header>
      <ol className="divide-y divide-border">
        {decisions.map((decision) => {
          const content = (
            <>
              <span
                className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${toneDot(decision.tone)}`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-xs font-medium text-muted-foreground">{decision.owner}</span>
                  {decision.value ? (
                    <span className="text-sm font-semibold tabular-nums text-foreground">
                      {decision.value}
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-sm font-semibold text-foreground">
                  {decision.title}
                </span>
                <span className="mt-1 block text-[13px] leading-5 text-muted-foreground">
                  {decision.detail}
                </span>
                {decision.action ? (
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    {decision.action}
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                ) : null}
              </span>
            </>
          );

          return (
            <li key={decision.key}>
              {decision.href ? (
                <Link
                  href={decision.href}
                  className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-secondary/50"
                >
                  {content}
                </Link>
              ) : (
                <div className="flex items-start gap-3 px-4 py-3.5">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function DeskTotals({ facts }: { facts: Fact[] }) {
  if (facts.length === 0) return null;
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="border-b border-border px-4 py-3.5">
        <h2 className="text-base font-semibold tracking-tight">Desk totals</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Today&apos;s position at a glance.</p>
      </header>
      <dl className="divide-y divide-border">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="flex items-baseline justify-between gap-4 px-4 py-3"
          >
            <dt className="text-xs leading-5 text-muted-foreground">{fact.label}</dt>
            <dd
              className={`shrink-0 text-right text-base font-semibold tabular-nums ${
                fact.tone === "good"
                  ? "text-[#15623A]"
                  : fact.tone === "attention"
                    ? "text-[#9A4206]"
                    : "text-foreground"
              }`}
            >
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function DoctorQueuePanel({ queues }: { queues: DoctorQueueSummary[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="border-b border-border px-4 py-3.5">
        <h2 className="text-base font-semibold tracking-tight">Doctor queues</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Checked-in patients waiting for each doctor today.
        </p>
      </header>
      {queues.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted-foreground">
          No checked-in patients are waiting for a doctor today.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {queues.map((queue) => (
            <li key={queue.doctorId} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="min-w-0 truncate text-sm font-medium">{queue.doctorName}</span>
              <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                {queue.queueCount} waiting
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FinanceSources({ data }: { data: RoleDashboardData }) {
  if (!data.financeToday) return null;
  const entries = Object.entries(data.financeToday.incomeBySource);
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="border-b border-border px-4 py-3.5">
        <h2 className="text-base font-semibold tracking-tight">Income by source</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Medicine purchases today: {formatAfn(data.financeToday.totalMedicinePurchasesMinor)} ·
          Refunds today: {formatAfn(data.financeToday.totalRefundsMinor)}
        </p>
      </header>
      {entries.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted-foreground">No income recorded today yet.</p>
      ) : (
        <dl className="divide-y divide-border">
          {entries.map(([source, amount]) => (
            <div key={source} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
              <dt className="text-sm text-muted-foreground">{SOURCE_LABELS[source] ?? source}</dt>
              <dd className="shrink-0 text-sm font-semibold tabular-nums">{formatAfn(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function AllModules({ hasIpd }: { hasIpd: boolean }) {
  const modules = [
    { href: "/app/patients", label: "Patients" },
    { href: "/app/appointments", label: "Appointments" },
    { href: "/app/opd", label: "Doctor OPD" },
    { href: "/app/cashier", label: "Cashier & Approvals" },
    { href: "/app/pharmacy", label: "Pharmacy" },
    { href: "/app/lab", label: "Lab & Radiology" },
    ...(hasIpd ? [{ href: "/app/ipd", label: "Wards & Beds" }] : []),
    { href: "/app/finance", label: "Finance" },
    { href: "/app/settings", label: "Hospital Setup" },
    { href: "/app/staff", label: "Staff" },
    { href: "/app/activity-log", label: "Activity Log" },
  ];
  return (
    <section aria-labelledby="all-modules-title" className="space-y-3">
      <div>
        <h2 id="all-modules-title" className="text-base font-semibold tracking-tight">
          All modules
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Open any hospital desk directly. Inpatient beds are included when enabled.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {modules.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="inline-flex h-10 items-center rounded-lg border border-input bg-card px-3.5 text-sm font-medium transition-colors hover:bg-secondary"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

export function DashboardView({ data }: { data: RoleDashboardData }) {
  const isAdmin = data.role === "hospital_admin";
  const decisions = buildDecisions(data);
  const facts = buildFacts(data);
  const primary = primaryAction(data.role, data);
  const secondary = secondaryAction(data.role, data);
  const showDoctorQueues = data.role === "receptionist";
  const showFinanceSources = data.role === "finance_manager" && data.financeToday !== null;

  const hero = (
    <section className="hero-section p-5 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="hero-badge">{roleLabel(data.role)} · {data.hasIpd ? "Hospital" : "Clinic"}</span>
            <span className="inline-flex items-center rounded border border-white/15 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-[#d7e3e6]">
              AFN · Asia/Kabul
            </span>
          </div>
          <h1 className="hero-title mb-1">{data.hospitalName}</h1>
          <p className="hero-subtitle">{roleIntro(data.role)}</p>
        </div>
        <div className="hero-divider hidden md:block" />
        <div className="flex flex-wrap items-center gap-2">
          {secondary ? (
            <Link
              href={secondary.href}
              className="inline-flex h-10 items-center rounded-md border border-white/20 bg-white/10 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
            >
              {secondary.label}
            </Link>
          ) : null}
          {primary ? (
            <Link
              href={primary.href}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-[#f4f0e6] px-3.5 text-sm font-semibold text-[#12262d] transition-colors hover:bg-white"
            >
              {primary.label}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );

  const statCards = facts.map((fact) => {
    const toneClass =
      fact.tone === "good"
        ? "border-[#c8dfcd] bg-[#e3f0e5] text-[#17613b]"
        : fact.tone === "attention"
          ? "border-[#edd8af] bg-[#fbf0da] text-[#8a4409]"
          : "border-border bg-background text-muted-foreground";
    return (
      <div key={fact.label} className="stat-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="stat-label">{fact.label}</span>
            <span className="stat-value">{fact.value}</span>
          </div>
          {fact.tone ? (
            <span
              className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase leading-none tracking-[0.08em] ${toneClass}`}
            >
              {fact.tone === "good" ? "Good" : fact.tone === "attention" ? "Attention" : "—"}
            </span>
          ) : null}
        </div>
      </div>
    );
  });

  if (isAdmin) {
    return (
      <div className="space-y-6">
        {hero}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {statCards.length > 0 ? statCards : (
            <div className="col-span-full stat-card">
              <span className="stat-label">No activity recorded today</span>
            </div>
          )}
        </div>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,1fr)]">
          <DecisionQueue decisions={decisions} />
          <div className="space-y-5">
            <AllModules hasIpd={data.hasIpd} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {hero}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {statCards.length > 0 ? statCards : (
          <div className="col-span-full stat-card">
            <span className="stat-label">No activity recorded today</span>
          </div>
        )}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,1fr)]">
        <DecisionQueue decisions={decisions} />
        <div className="space-y-5">
          {showDoctorQueues ? <DoctorQueuePanel queues={data.doctorQueues} /> : null}
          {showFinanceSources ? <FinanceSources data={data} /> : null}
          <AllModules hasIpd={data.hasIpd} />
        </div>
      </div>
    </div>
  );
}

function roleLabel(role: string): string {
  const labels: Record<string, string> = {
    hospital_admin: "Hospital Admin",
    receptionist: "Reception",
    doctor: "Doctor",
    cashier: "Cashier",
    pharmacist: "Pharmacist",
    lab_technician: "Lab Technician",
    ward_staff: "Ward Staff",
    finance_manager: "Finance Manager",
  };
  return labels[role] ?? role;
}
