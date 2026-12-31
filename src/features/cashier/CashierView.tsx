"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";

import {
  applyDiscountAction,
  checkoutVisitAction,
  collectPaymentAction,
  requestRefundAction,
  reviewRefundAction,
  searchCashierAction,
} from "@/app/app/cashier-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageToast } from "@/lib/notify";
import type {
  CashierBillRow,
  CashierPageData,
  CashierRefundRow,
} from "@/server/hospital/cashier";

type CashierTab = "bills" | "checkout" | "refunds";

export function CashierView({ initial }: { initial: CashierPageData }) {
  const [data, setData] = useState<CashierPageData>(initial);
  const [optimisticBills, applyOptimisticPayment] = useOptimistic(
    data.bills,
    (bills, update: { invoiceId: string; amount: number }) =>
      bills.map((b) => {
        if (b.id !== update.invoiceId) return b;
        const paid = Math.min(b.total_minor - b.discount_minor, b.paid_minor + update.amount);
        const balance = Math.max(0, b.total_minor - b.discount_minor - paid);
        return {
          ...b,
          paid_minor: paid,
          balance_minor: balance,
          status: balance === 0 ? "paid" : "partial",
        };
      }),
  );
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);
  const [tab, setTab] = useState<CashierTab>("bills");

  function refresh(nextQuery = query) {
    startTransition(async () => {
      const fresh = await searchCashierAction(nextQuery);
      setData(fresh);
    });
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      startTransition(async () => {
        const fresh = await searchCashierAction(query);
        setData(fresh);
      });
    }, 20000);
    return () => window.clearInterval(timer);
  }, [query, startTransition]);

  const openBills = optimisticBills.filter((b) => b.status === "unpaid" || b.status === "partial");
  const paidBills = optimisticBills.filter((b) => b.status === "paid");
  const pendingRefunds = data.refunds.filter((r) => r.status === "pending");
  const reviewedRefunds = data.refunds.filter((r) => r.status !== "pending");

  async function handleApplyDiscount(bill: CashierBillRow, discountMinor: number, reason: string) {
    setMessage(null);
    const fd = new FormData();
    fd.set("invoiceId", bill.id);
    fd.set("discountMinor", String(discountMinor));
    fd.set("reason", reason);
    const res = await applyDiscountAction(fd);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return false;
    }
    setMessage({
      type: "ok",
      text: `Approved ${discountMinor} AFN discount on ${bill.bill_no}.`,
    });
    refresh();
    return true;
  }

  async function handleRequestRefund(bill: CashierBillRow, amountMinor: number, reason: string) {
    setMessage(null);
    const fd = new FormData();
    fd.set("invoiceId", bill.id);
    fd.set("amountMinor", String(amountMinor));
    fd.set("reason", reason);
    const res = await requestRefundAction(fd);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return false;
    }
    setMessage({
      type: "ok",
      text: `Refund request for ${amountMinor} AFN on ${bill.bill_no} sent for admin approval.`,
    });
    refresh();
    return true;
  }

  function handleReviewRefund(refund: CashierRefundRow, decision: "approved" | "rejected") {
    const label = decision === "approved" ? "Approve" : "Reject";
    if (
      !window.confirm(
        `${label} refund of ${refund.amountMinor} AFN on ${refund.billNo || "this bill"}?`,
      )
    ) {
      return;
    }
    setMessage(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("refundId", refund.id);
      fd.set("decision", decision);
      const res = await reviewRefundAction(fd);
      if (!res.ok) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({
        type: "ok",
        text: `Refund ${decision} for ${refund.billNo || "bill"}.`,
      });
      refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Cashier Desk</span>
            </div>
            <h1 className="hero-title">Cashier &amp; Approvals</h1>
            <p className="hero-subtitle">Search by patient, phone, Patient ID, or bill number. Collect full or partial payments and print receipts. Today&apos;s collection: {data.todayCollectionMinor.toLocaleString()} AFN.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-lg border border-white/20 bg-white/10 p-1 gap-1">
              <Button
                type="button"
                size="sm"
                variant={tab === "bills" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("bills")}
              >
                Open Bills ({openBills.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === "checkout" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("checkout")}
              >
                Visit Checkout ({data.openVisits.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === "refunds" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("refunds")}
              >
                Refund Requests ({pendingRefunds.length})
              </Button>
            </div>
          </div>
        </div>
      </section>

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
                    key={`${bill.id}-${bill.paid_minor}`}
                    bill={bill}
                    pending={pending}
                    isAdmin={data.isAdmin}
                    onCollect={async (amount) => {
                      setMessage(null);
                      startTransition(async () => {
                        applyOptimisticPayment({ invoiceId: bill.id, amount });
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
                          const fresh = await searchCashierAction(query);
                          setData(fresh);
                        }
                      });
                    }}
                    onApplyDiscount={(discountMinor, reason) =>
                      handleApplyDiscount(bill, discountMinor, reason)
                    }
                    onRequestRefund={(amountMinor, reason) =>
                      handleRequestRefund(bill, amountMinor, reason)
                    }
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
                <PaidBillRow
                  key={`${bill.id}-${bill.paid_minor}`}
                  bill={bill}
                  pending={pending}
                  onRequestRefund={(amountMinor, reason) =>
                    handleRequestRefund(bill, amountMinor, reason)
                  }
                />
              ))}
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === "checkout" ? (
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
      ) : null}

      {tab === "refunds" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Pending Refund Requests ({pendingRefunds.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingRefunds.length === 0 ? (
                <p className="text-sm text-muted-foreground">No pending refund requests.</p>
              ) : (
                pendingRefunds.map((refund) => (
                  <div
                    key={refund.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold">
                        {refund.billNo || "Bill"} — {refund.patientName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Refund: <strong>{refund.amountMinor} AFN</strong> · Reason:{" "}
                        {refund.reason} · Requested by {refund.requestedBy}
                      </div>
                    </div>
                    {data.isAdmin ? (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending}
                          onClick={() => handleReviewRefund(refund, "approved")}
                        >
                          Approve Refund
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => handleReviewRefund(refund, "rejected")}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        Waiting for Hospital Admin
                      </span>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Refund History ({reviewedRefunds.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {reviewedRefunds.length === 0 ? (
                <p className="text-sm text-muted-foreground">No reviewed refunds yet.</p>
              ) : (
                reviewedRefunds.map((refund) => (
                  <div
                    key={refund.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold">
                        {refund.billNo || "Bill"} — {refund.patientName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {refund.amountMinor} AFN · {refund.reason} · Requested by{" "}
                        {refund.requestedBy}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        refund.status === "approved"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-destructive/10 text-destructive"
                      }`}
                    >
                      {refund.status === "approved" ? "Approved" : "Rejected"}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function BillPaymentCard({
  bill,
  pending,
  isAdmin,
  onCollect,
  onApplyDiscount,
  onRequestRefund,
}: {
  bill: CashierBillRow;
  pending: boolean;
  isAdmin: boolean;
  onCollect: (amount: number) => Promise<void>;
  onApplyDiscount: (discountMinor: number, reason: string) => Promise<boolean>;
  onRequestRefund: (amountMinor: number, reason: string) => Promise<boolean>;
}) {
  const [amount, setAmount] = useState(String(bill.balance_minor));
  const [showDiscount, setShowDiscount] = useState(false);
  const [discountMinor, setDiscountMinor] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [showRefund, setShowRefund] = useState(false);
  const [refundMinor, setRefundMinor] = useState(String(bill.refundableMinor));
  const [refundReason, setRefundReason] = useState("");

  return (
    <div className="rounded-md border border-border p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold">
            <span className="font-mono">{bill.bill_no}</span> — {bill.patient_name}{" "}
            {bill.patient_mrn ? `(${bill.patient_mrn})` : "(Walk-in)"}
          </div>
          <div className="text-xs text-muted-foreground">
            {bill.category} · Total: {bill.total_minor} AFN
            {bill.discount_minor > 0 ? ` · Discount: ${bill.discount_minor} AFN` : ""} · Paid:{" "}
            {bill.paid_minor} AFN ·{" "}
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

      {isAdmin || bill.refundableMinor > 0 ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-2">
          {isAdmin ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setShowDiscount((open) => !open)}
            >
              {showDiscount ? "Close Discount" : "Apply Discount"}
            </Button>
          ) : null}
          {bill.refundableMinor > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setShowRefund((open) => !open)}
            >
              {showRefund ? "Close Refund" : "Request Refund"}
            </Button>
          ) : null}
        </div>
      ) : null}

      {isAdmin && showDiscount ? (
        <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
          <div className="text-xs font-semibold">Hospital Admin Discount Approval</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Discount (AFN)</Label>
              <Input
                type="number"
                min={1}
                max={bill.total_minor - bill.paid_minor}
                value={discountMinor}
                onChange={(e) => setDiscountMinor(e.target.value)}
                placeholder="Amount"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Reason *</Label>
              <Input
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder="Why this discount is approved"
              />
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={pending || !discountMinor || !discountReason.trim()}
            onClick={async () => {
              const value = Number(discountMinor);
              if (!Number.isInteger(value) || value <= 0) return;
              if (
                !window.confirm(
                  `Apply ${value} AFN discount to ${bill.bill_no}? Reason: ${discountReason.trim()}`,
                )
              ) {
                return;
              }
              const ok = await onApplyDiscount(value, discountReason.trim());
              if (ok) {
                setShowDiscount(false);
                setDiscountMinor("");
                setDiscountReason("");
              }
            }}
          >
            Confirm Discount
          </Button>
        </div>
      ) : null}

      {showRefund && bill.refundableMinor > 0 ? (
        <RefundRequestFields
          bill={bill}
          pending={pending}
          refundMinor={refundMinor}
          setRefundMinor={setRefundMinor}
          refundReason={refundReason}
          setRefundReason={setRefundReason}
          onRequestRefund={onRequestRefund}
          onDone={() => {
            setShowRefund(false);
            setRefundReason("");
          }}
        />
      ) : null}
    </div>
  );
}

function PaidBillRow({
  bill,
  pending,
  onRequestRefund,
}: {
  bill: CashierBillRow;
  pending: boolean;
  onRequestRefund: (amountMinor: number, reason: string) => Promise<boolean>;
}) {
  const [showRefund, setShowRefund] = useState(false);
  const [refundMinor, setRefundMinor] = useState(String(bill.refundableMinor));
  const [refundReason, setRefundReason] = useState("");
  const pendingRefundMinor = Math.max(0, bill.paid_minor - bill.refundableMinor);

  return (
    <div className="rounded-md border border-border p-3 text-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono font-semibold">{bill.bill_no}</span> —{" "}
          {bill.patient_name} {bill.patient_mrn ? `(${bill.patient_mrn})` : "(Walk-in)"}
          <div className="text-xs text-muted-foreground">
            {bill.category} · Total: {bill.total_minor} AFN · Paid: {bill.paid_minor} AFN
            {pendingRefundMinor > 0 ? ` · Pending refund: ${pendingRefundMinor} AFN` : ""}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          {bill.refundableMinor > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setShowRefund((open) => !open)}
            >
              {showRefund ? "Close Refund" : "Request Refund"}
            </Button>
          ) : null}
        </div>
      </div>

      {showRefund && bill.refundableMinor > 0 ? (
        <RefundRequestFields
          bill={bill}
          pending={pending}
          refundMinor={refundMinor}
          setRefundMinor={setRefundMinor}
          refundReason={refundReason}
          setRefundReason={setRefundReason}
          onRequestRefund={onRequestRefund}
          onDone={() => {
            setShowRefund(false);
            setRefundReason("");
          }}
        />
      ) : null}
    </div>
  );
}

function RefundRequestFields({
  bill,
  pending,
  refundMinor,
  setRefundMinor,
  refundReason,
  setRefundReason,
  onRequestRefund,
  onDone,
}: {
  bill: CashierBillRow;
  pending: boolean;
  refundMinor: string;
  setRefundMinor: (value: string) => void;
  refundReason: string;
  setRefundReason: (value: string) => void;
  onRequestRefund: (amountMinor: number, reason: string) => Promise<boolean>;
  onDone: () => void;
}) {
  return (
    <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
      <div className="text-xs font-semibold">
        Refund Request — Refundable: {bill.refundableMinor} AFN
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Refund Amount (AFN)</Label>
          <Input
            type="number"
            min={1}
            max={bill.refundableMinor}
            value={refundMinor}
            onChange={(e) => setRefundMinor(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Reason *</Label>
          <Input
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
            placeholder="Why the patient is being refunded"
          />
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        disabled={pending || !refundMinor || !refundReason.trim()}
        onClick={async () => {
          const value = Number(refundMinor);
          if (!Number.isInteger(value) || value <= 0 || value > bill.refundableMinor) return;
          if (
            !window.confirm(
              `Request refund of ${value} AFN for ${bill.bill_no}? Reason: ${refundReason.trim()}`,
            )
          ) {
            return;
          }
          const ok = await onRequestRefund(value, refundReason.trim());
          if (ok) onDone();
        }}
      >
        Submit Refund Request
      </Button>
    </div>
  );
}
