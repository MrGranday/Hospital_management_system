"use client";

import { useState, useTransition } from "react";

import { loadFinanceReportAction, recordExpenseAction } from "@/app/app/finance-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageToast } from "@/lib/notify";
import type { FinanceReportData } from "@/server/hospital/finance";

const SOURCE_LABELS: Record<string, string> = {
  appointment: "Appointments",
  pharmacy_patient: "Pharmacy (Patients)",
  pharmacy_walkin: "Pharmacy (Walk-in)",
  lab_patient: "Lab (Patients)",
  lab_walkin: "Lab (Walk-in)",
  bed_stay: "IPD / Bed Stay",
  other: "Other",
};

export function FinanceView({ initial }: { initial: FinanceReportData }) {
  const [report, setReport] = useState<FinanceReportData>(initial);
  const [fromDate, setFromDate] = useState(initial.fromDate);
  const [toDate, setToDate] = useState(initial.toDate);
  const [catId, setCatId] = useState(initial.categories[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);

  function exportCsv() {
    const rows = [
      ["Source", "Amount (AFN)"],
      ...Object.entries(report.incomeBySource).map(([k, v]) => [SOURCE_LABELS[k] ?? k, String(v)]),
      ["Total Income", String(report.totalIncomeMinor)],
      ["Total Expenses", String(report.totalExpensesMinor)],
      ["Total Medicine Purchases", String(report.totalMedicinePurchasesMinor)],
      ["Total Refunds", String(report.totalRefundsMinor)],
      ["Net", String(report.netMinor)],
      ["Outstanding", String(report.outstandingMinor)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finance-${report.fromDate}-to-${report.toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Finance</span>
            </div>
            <h1 className="hero-title">Finance Report</h1>
            <p className="hero-subtitle">Income reflects money actually received. Income by source, expenses, net, outstanding, collection per cashier.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={exportCsv}>
              Export CSV
            </Button>
          </div>
        </div>
      </section>
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4">
        <div className="space-y-1">
          <Label>From</Label>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>To</Label>
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const fresh = await loadFinanceReportAction(fromDate, toDate);
              setReport(fresh);
            })
          }
        >
          Apply Range
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Money In</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-700">
            {report.totalIncomeMinor.toLocaleString()} AFN
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Expenses</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-amber-700">
            {report.totalExpensesMinor.toLocaleString()} AFN
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Medicine Purchases</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-amber-700">
            {report.totalMedicinePurchasesMinor.toLocaleString()} AFN
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Refunds</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-amber-700">
            {report.totalRefundsMinor.toLocaleString()} AFN
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Net</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {report.netMinor.toLocaleString()} AFN
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Outstanding</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-destructive">
            {report.outstandingMinor.toLocaleString()} AFN
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Income by Source</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {Object.entries(report.incomeBySource).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-border pb-1.5 last:border-0">
                <span>{SOURCE_LABELS[k] ?? k}</span>
                <span className="font-semibold">{v.toLocaleString()} AFN</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Collection per Cashier</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {report.collectionByCashier.length === 0 ? (
              <p className="text-muted-foreground">No collections in this range.</p>
            ) : (
              report.collectionByCashier.map((c, idx) => (
                <div key={idx} className="flex justify-between border-b border-border pb-1.5 last:border-0">
                  <span>{c.cashierName}</span>
                  <span className="font-semibold">{c.amountMinor.toLocaleString()} AFN</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Record Expense</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {message ? (
            <div
              role="alert"
              className={`rounded-md border p-3 text-sm ${
                message.type === "ok"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {message.text}
            </div>
          ) : null}

          <form
            action={(fd) => {
              setMessage(null);
              startTransition(async () => {
                const res = await recordExpenseAction(fd);
                if (!res.ok) setMessage({ type: "err", text: res.error });
                else {
                  setMessage({ type: "ok", text: "Expense recorded." });
                  const fresh = await loadFinanceReportAction(fromDate, toDate);
                  setReport(fresh);
                }
              });
            }}
            className="space-y-3"
          >
            <input type="hidden" name="categoryId" value={catId} />
            {report.categories.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {report.categories.map((c) => (
                  <Button
                    key={c.id}
                    type="button"
                    size="sm"
                    variant={catId === c.id ? "default" : "outline"}
                    onClick={() => setCatId(c.id)}
                  >
                    {c.name}
                  </Button>
                ))}
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <Input name="amountMinor" type="number" min={1} placeholder="Amount AFN *" required />
              <Input name="expenseDate" type="date" defaultValue={toDate} required />
              <Input name="note" placeholder="Note (e.g. Generator fuel)" />
            </div>
            <Button type="submit" disabled={pending}>
              Save Expense
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
