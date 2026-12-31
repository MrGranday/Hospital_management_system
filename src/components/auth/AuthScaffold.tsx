import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { BrandLockup } from "@/components/shared/BrandMark";

const WORKFLOW_STEPS = [
  {
    number: "01",
    title: "Register & book",
    detail: "Search first, then issue the MRN, token, and fee bill.",
  },
  {
    number: "02",
    title: "Treat & record",
    detail: "Doctor notes, prescriptions, lab orders, and ward care stay on one visit.",
  },
  {
    number: "03",
    title: "Collect & report",
    detail: "Every payment goes through the cashier and appears in finance.",
  },
] as const;

export function AuthScaffold({
  kicker,
  title,
  description,
  children,
  footer,
}: {
  kicker: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto grid min-h-screen w-full max-w-[1320px] lg:grid-cols-[minmax(0,1.08fr)_minmax(430px,0.92fr)]">
        <section className="hidden flex-col justify-between border-r border-border px-10 py-10 lg:flex xl:px-16">
          <div className="flex items-center justify-between gap-6">
            <Link
              href="/"
              className="w-fit rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              aria-label="MediCore home"
            >
              <BrandLockup />
            </Link>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Afghanistan · AFN
            </span>
          </div>

          <div className="max-w-[36rem] py-10">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-clay-deep">
              Clinic operations / one record
            </p>
            <p className="mt-5 text-[clamp(3rem,5.1vw,5.25rem)] font-semibold leading-[0.94] tracking-[-0.06em] text-foreground">
              From reception to the cashier, one clear record.
            </p>
            <p className="mt-6 max-w-[48ch] text-[1.05rem] leading-relaxed text-muted-foreground">
              Registration, appointments, OPD, pharmacy, lab, wards, and finance — separated by
              hospital and simple for every staff member.
            </p>

            <ol className="mt-10 max-w-[34rem] border-t border-border">
              {WORKFLOW_STEPS.map((step) => (
                <li
                  key={step.number}
                  className="grid grid-cols-[34px_minmax(0,1fr)] gap-4 border-b border-border py-4"
                >
                  <span className="font-mono text-[11px] leading-5 text-clay-deep">
                    {step.number}
                  </span>
                  <div>
                    <p className="text-sm font-semibold tracking-[-0.015em] text-foreground">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex max-w-[36rem] items-start gap-2.5 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Each hospital&apos;s records are isolated. Access follows the staff member&apos;s
              fixed role.
            </span>
          </div>
        </section>

        <section className="flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:justify-center lg:px-12 xl:px-16">
          <div className="mx-auto flex w-full max-w-[430px] flex-1 flex-col justify-center lg:flex-none">
            <div className="mb-8 flex items-center justify-between gap-4 lg:hidden">
              <Link
                href="/"
                className="w-fit rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                aria-label="MediCore home"
              >
                <BrandLockup />
              </Link>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                AFN
              </span>
            </div>

            <div className="mb-7">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-clay-deep">
                {kicker}
              </p>
              <h1 className="mt-2 text-[2rem] font-semibold leading-[1.05] tracking-[-0.045em] text-foreground sm:text-[2.3rem]">
                {title}
              </h1>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-muted-foreground">
                {description}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-[0_20px_50px_-36px_rgba(18,38,45,0.45)] sm:p-7">
              {children}
            </div>

            {footer ? <div className="mt-5">{footer}</div> : null}

            <p className="mt-8 hidden text-[11px] text-muted-foreground lg:block">
              MediCore by Binary Code · Hospital &amp; Clinic Management
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
