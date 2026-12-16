"use client";

import { useState, useTransition } from "react";

import {
  checkoutVisitAction,
  collectPaymentAction,
  searchCashierAction,
} from "@/app/app/cashier-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { CashierBillRow, CashierPageData } from "@/server/hospital/cashier";

export function CashierView({ initial }: { initial: CashierPageData }) {
  const [data, setData] = useState<CashierPageData>(initial);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [tab, setTab] = useState<"bills" | "checkout">("bills");

  function refresh(nextQuery = query) {
    startTransition(async () => {
      const fresh = await searchCashierAction(nextQuery);
      setData(fresh);
    });
  }

  const openBills = data.bills.filter((b) => b.status === "unpaid" || b.status === "partial");
  const paidBills = data.bills.filter((b) => b.status === "paid");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cashier</h1>
          <p className="text-sm text-muted-foreground">
            Today&apos;s Collection:{" "}
            <strong className="text-foreground">
              {data.todayCollectionMinor.toLocaleString()} AFN
            </strong>
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant={tab === "bills" ? "default" : "outline"}
            onClick={() => setTab("bills")}
          >
            Open Bills ({openBills.length})
          </Button>
          <Button
            type="button"
            variant={tab === "checkout" ? "default" : "outline"}
            onClick={() => setTab("checkout")}
          >
            Visit Checkout ({data.openVisits.length})
          </Button>
        </div>
      </div>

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

      {tab === "bills" ? (
        <>
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              refresh(e.target.value);
            }}
            placeholder="Search by bill number (B-1001), patient name, phone, or Patient ID..."
          />

          <Card>
            <CardHeader>
              <CardTitle>Unpaid & Partial Bills ({openBills.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {openBills.length === 0 ? (
                <p className="text-sm text-muted-foreground">No unpaid bills.</p>
              ) : (
                openBills.map((bill) => (
                  <BillPaymentCard
                    key={bill.id}
                    bill={bill}
                    pending={pending}
                    onCollect={async (amount) => {
                      setMessage(null);
                      const fd = new FormData();
                      fd.set("invoiceId", bill.id);
                      fd.set("amountMinor", String(amount));
                      const res = await collectPaymentAction(fd);
                      if (!res.ok) {
                        setMessage({ type: "err", text: res.error });
                      } else {
                        setMessage({
                          type: "ok",
                          text: `Collected ${amount} AFN on ${bill.bill_no} (${res.newStatus}).`,
                        });
                        refresh();
                      }
                    }}
                  />
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Paid Bills ({paidBills.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {paidBills.slice(0, 15).map((bill) => (
                <div
                  key={bill.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm"
                >
                  <div>
                    <span className="font-mono font-semibold">{bill.bill_no}</span> —{" "}
                    {bill.patient_name}{" "}
                    {bill.patient_mrn ? `(${bill.patient_mrn})` : "(Walk-in)"}
                    <div className="text-xs text-muted-foreground">
                      {bill.category} · Total: {bill.total_minor} AFN · Paid: {bill.paid_minor} AFN
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      Paid
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => window.open(`/app/print/receipt/${bill.id}`, "_blank")}
                    >
                      Print Receipt
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Open Visits Checkout</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.openVisits.length === 0 ? (
              <p className="text-sm text-muted-foreground">No open visits.</p>
            ) : (
              data.openVisits.map((v) => (
                <div key={v.visitId} className="rounded-md border border-border p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">
                        {v.patientName} ({v.patientMrn}) — {v.visitType.toUpperCase()}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Bills: {v.bills.length} · Remaining Balance:{" "}
                        <strong>{v.totalBalanceMinor} AFN</strong>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => window.open(`/app/print/clearance/${v.visitId}`, "_blank")}
                      >
                        Clearance Slip
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending || (v.totalBalanceMinor > 0 && !data.isAdmin)}
                        onClick={() => {
                          let reason: string | undefined;
                          if (v.totalBalanceMinor > 0) {
                            const entered = window.prompt(
                              `Visit still owes ${v.totalBalanceMinor} AFN. Enter admin approval reason:`,
                            );
                            if (!entered) return;
                            reason = entered;
                          } else if (!window.confirm(`Close visit for ${v.patientName}?`)) {
                            return;
                          }
                          startTransition(async () => {
                            const res = await checkoutVisitAction(v.visitId, reason);
                            if (!res.ok) setMessage({ type: "err", text: res.error });
                            else {
                              setMessage({
                                type: "ok",
                                text: `Visit closed for ${v.patientName}.`,
                              });
                              refresh();
                            }
                          });
                        }}
                      >
                        Checkout & Close
                      </Button>
                    </div>
                  </div>
                  {v.bills.length > 0 ? (
                    <div className="text-xs text-muted-foreground space-y-1 border-t border-border pt-2">
                      {v.bills.map((b) => (
                        <div key={b.id} className="flex justify-between">
                          <span>
                            {b.bill_no} ({b.category})
                          </span>
                          <span>
                            {b.paid_minor} / {b.total_minor - b.discount_minor} AFN ({b.status})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function BillPaymentCard({
  bill,
  pending,
  onCollect,
}: {
  bill: CashierBillRow;
  pending: boolean;
  onCollect: (amount: number) => Promise<void>;
}) {
  const [amount, setAmount] = useState(String(bill.balance_minor));

  return (
    <div className="rounded-md border border-border p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold">
            <span className="font-mono">{bill.bill_no}</span> — {bill.patient_name}{" "}
            {bill.patient_mrn ? `(${bill.patient_mrn})` : "(Walk-in)"}
          </div>
          <div className="text-xs text-muted-foreground">
            {bill.category} · Total: {bill.total_minor} AFN · Paid: {bill.paid_minor} AFN ·{" "}
            <strong className="text-amber-700">Balance: {bill.balance_minor} AFN</strong>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={1}
            max={bill.balance_minor}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-28"
          />
          <Button
            type="button"
            disabled={pending}
            onClick={() => onCollect(Number(amount))}
          >
            Collect
          </Button>
        </div>
      </div>

      {bill.lines.length > 0 ? (
        <div className="text-xs text-muted-foreground border-t border-border pt-2 space-y-0.5">
          {bill.lines.map((l) => (
            <div key={l.id} className="flex justify-between">
              <span>
                {l.description} × {l.quantity}
              </span>
              <span>{l.line_total_minor} AFN</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
