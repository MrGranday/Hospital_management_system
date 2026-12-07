"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Plus, Printer, Receipt, Search, UserPlus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type {
  CashierInvoiceDetailUi,
  CashierInvoiceUi,
  ServiceUi,
  WalkInCustomerUi,
} from "@/features/billing/billing-types";
import {
  applyInvoiceDiscountForUi,
  createWalkInCustomerForUi,
  createWalkInInvoiceForUi,
  getCashierInvoiceForUi,
  listCashierInvoicesForUi,
  listServicesForUi,
  recordSplitPaymentForUi,
  searchWalkInCustomersForUi,
} from "@/features/billing/ui-actions";
import { formatMoney, minorUnitsPerMajor } from "@/lib/money";
import { printDoc, printInvoice } from "@/lib/print";

type PaymentMethod = "cash" | "card" | "transfer";

type PaymentDraft = {
  method: PaymentMethod;
  amount: string;
  reference: string;
  received: string;
};

type WalkInLine = {
  serviceId: string;
  quantity: string;
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  transfer: "Bank transfer",
};

function paymentAmount(draft: PaymentDraft, factor: number): number {
  return Math.round(Number(draft.amount || "0") * factor);
}

export default function Cashier() {
  const [invoices, setInvoices] = useState<CashierInvoiceUi[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [canCollect, setCanCollect] = useState(false);
  const [canDiscount, setCanDiscount] = useState(false);
  const [canPrint, setCanPrint] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CashierInvoiceDetailUi | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [paymentDrafts, setPaymentDrafts] = useState<PaymentDraft[]>([]);
  const [collectError, setCollectError] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [receiptNotice, setReceiptNotice] = useState("");
  const [discountAmount, setDiscountAmount] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [discountError, setDiscountError] = useState("");
  const [discounting, setDiscounting] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInCustomers, setWalkInCustomers] = useState<WalkInCustomerUi[]>([]);
  const [walkInServices, setWalkInServices] = useState<ServiceUi[]>([]);
  const [walkInQuery, setWalkInQuery] = useState("");
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [walkInCustomerId, setWalkInCustomerId] = useState("");
  const [walkInLines, setWalkInLines] = useState<WalkInLine[]>([{ serviceId: "", quantity: "1" }]);
  const [walkInError, setWalkInError] = useState("");
  const [walkInSaving, setWalkInSaving] = useState(false);

  const factor = detail ? minorUnitsPerMajor(detail.invoice.currency) : 1;

  const loadInvoices = useCallback(async (search: string) => {
    setLoading(true);
    const result = await listCashierInvoicesForUi({ query: search, limit: 100 });
    if (!result.ok) {
      setError(result.error);
      setInvoices([]);
    } else {
      setError("");
      setInvoices(result.invoices);
      setCanCollect(result.canCollect);
      setCanDiscount(result.canDiscount);
      setCanPrint(result.canPrint);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadInvoices(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, loadInvoices]);

  const openInvoice = async (invoiceId: string) => {
    setSelectedId(invoiceId);
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    setCollectError("");
    setReceiptNotice("");
    setDiscountError("");
    const result = await getCashierInvoiceForUi(invoiceId);
    setDetailLoading(false);
    if (!result.ok) {
      setDetailError(result.error);
      return;
    }
    setDetail(result.detail);
    setCanCollect(result.canCollect);
    setCanDiscount(result.canDiscount);
    setCanPrint(result.canPrint);
    const invoiceFactor = minorUnitsPerMajor(result.detail.invoice.currency);
    const balance = result.detail.invoice.balanceMinor / invoiceFactor;
    setPaymentDrafts([{ method: "cash", amount: String(balance), reference: "", received: "" }]);
    setDiscountAmount(String(result.detail.invoice.discountMinor / invoiceFactor));
    setDiscountReason(result.detail.invoice.discountReason ?? "");
  };

  const closeDetail = () => {
    setSelectedId(null);
    setDetail(null);
    setDetailError("");
    setCollectError("");
    setReceiptNotice("");
  };

  const addPaymentRow = () => {
    setPaymentDrafts((rows) => [...rows, { method: "card", amount: "", reference: "", received: "" }]);
  };

  const updatePayment = (index: number, patch: Partial<PaymentDraft>) => {
    setPaymentDrafts((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  };

  const removePayment = (index: number) => {
    setPaymentDrafts((rows) => rows.filter((_, rowIndex) => rowIndex !== index));
  };

  const collect = async () => {
    if (!detail) return;
    setCollecting(true);
    setCollectError("");
    const payments = paymentDrafts.map((draft) => {
      const amountMinor = paymentAmount(draft, factor);
      const receivedMinor =
        draft.method === "cash"
          ? Math.round(Number(draft.received || draft.amount || "0") * factor)
          : amountMinor;
      return {
        method: draft.method,
        amountMinor,
        reference: draft.reference,
        receivedMinor,
        changeMinor: draft.method === "cash" ? Math.max(0, receivedMinor - amountMinor) : 0,
      };
    });
    const result = await recordSplitPaymentForUi({
      invoiceId: detail.invoice.id,
      payments,
      createReceipt: true,
    });
    setCollecting(false);
    if (!result.ok) {
      setCollectError(result.error);
      return;
    }
    setReceiptNotice(result.receipt_no ? `Receipt ${result.receipt_no} created.` : "Payment recorded.");
    await loadInvoices(query);
    await openInvoice(detail.invoice.id);
    setReceiptNotice(result.receipt_no ? `Receipt ${result.receipt_no} created.` : "Payment recorded.");
  };

  const applyDiscount = async () => {
    if (!detail) return;
    setDiscounting(true);
    setDiscountError("");
    const result = await applyInvoiceDiscountForUi({
      invoiceId: detail.invoice.id,
      discountMinor: Math.round(Number(discountAmount || "0") * factor),
      reason: discountReason,
    });
    setDiscounting(false);
    if (!result.ok) {
      setDiscountError(result.error);
      return;
    }
    await loadInvoices(query);
    await openInvoice(detail.invoice.id);
  };

  const printCurrentInvoice = () => {
    if (!detail) return;
    const invoiceFactor = minorUnitsPerMajor(detail.invoice.currency);
    printInvoice({
      number: detail.invoice.number,
      patientName: detail.invoice.ownerName,
      mrn: detail.invoice.ownerMrn ?? "N/A",
      date: detail.invoice.issuedAt ?? detail.invoice.createdAt,
      department: "Cashier",
      amount: detail.invoice.totalMinor / invoiceFactor,
      paid: detail.invoice.paidMinor / invoiceFactor,
      items: detail.lines.map((line) => ({
        description: line.description,
        qty: line.quantity,
        rate: line.unitPriceMinor / invoiceFactor,
        total: line.lineTotalMinor / invoiceFactor,
      })),
    });
  };

  const printLatestReceipt = () => {
    if (!detail) return;
    const invoiceFactor = minorUnitsPerMajor(detail.invoice.currency);
    const receipt = detail.receipts[0];
    const body = `<table><thead><tr><th>Invoice</th><th>Method</th><th>Amount</th></tr></thead><tbody>${detail.payments
      .map(
        (payment) =>
          `<tr><td>${detail.invoice.number}</td><td>${payment.method}</td><td>${formatMoney({
            amountMinor: payment.amountMinor,
            currency: detail.invoice.currency,
          })}</td></tr>`,
      )
      .join("")}</tbody></table><div class="total-section"><div class="row grand"><span>Total</span><span>${formatMoney({
      amountMinor: detail.invoice.paidMinor,
      currency: detail.invoice.currency,
    })}</span></div></div>`;
    printDoc({
      title: `Receipt ${receipt?.receiptNo ?? detail.invoice.number}`,
      docType: "Receipt",
      docNum: receipt?.receiptNo ?? detail.invoice.number,
      patient: detail.invoice.ownerName,
      mrn: detail.invoice.ownerMrn ?? "N/A",
      date: new Date().toLocaleString(),
      body,
      footer: `Invoice total: ${formatMoney({
        amountMinor: detail.invoice.totalMinor,
        currency: detail.invoice.currency,
      })}. Paid: ${formatMoney({ amountMinor: detail.invoice.paidMinor, currency: detail.invoice.currency })}.`,
    });
  };

  const openWalkIn = async () => {
    setWalkInOpen(true);
    setWalkInError("");
    setWalkInCustomerId("");
    setWalkInName("");
    setWalkInPhone("");
    setWalkInQuery("");
    setWalkInLines([{ serviceId: "", quantity: "1" }]);
    const [servicesResult, customersResult] = await Promise.all([
      listServicesForUi({ includeInactive: false }),
      searchWalkInCustomersForUi(""),
    ]);
    if (servicesResult.ok) setWalkInServices(servicesResult.services);
    if (customersResult.ok) setWalkInCustomers(customersResult.customers);
  };

  useEffect(() => {
    if (!walkInOpen) return;
    const timer = setTimeout(async () => {
      const result = await searchWalkInCustomersForUi(walkInQuery);
      if (result.ok) setWalkInCustomers(result.customers);
    }, 200);
    return () => clearTimeout(timer);
  }, [walkInOpen, walkInQuery]);

  const createCustomer = async () => {
    setWalkInError("");
    const result = await createWalkInCustomerForUi({ fullName: walkInName, phone: walkInPhone });
    if (!result.ok) {
      setWalkInError(result.error);
      return;
    }
    setWalkInCustomerId(result.customerId);
    setWalkInName("");
    setWalkInPhone("");
    const refreshed = await searchWalkInCustomersForUi(walkInQuery);
    if (refreshed.ok) setWalkInCustomers(refreshed.customers);
  };

  const updateLine = (index: number, patch: Partial<WalkInLine>) => {
    setWalkInLines((lines) => lines.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)));
  };

  const submitWalkIn = async () => {
    setWalkInSaving(true);
    setWalkInError("");
    const result = await createWalkInInvoiceForUi({
      customerId: walkInCustomerId,
      lines: walkInLines.map((line) => ({
        serviceId: line.serviceId || undefined,
        quantity: Number(line.quantity || "1"),
      })),
    });
    setWalkInSaving(false);
    if (!result.ok) {
      setWalkInError(result.error);
      return;
    }
    setWalkInOpen(false);
    await loadInvoices(query);
    await openInvoice(result.invoiceId);
  };

  const stats = useMemo(() => {
    const balance = invoices.reduce((sum, invoice) => sum + invoice.balanceMinor, 0);
    const paid = invoices.reduce((sum, invoice) => sum + invoice.paidMinor, 0);
    return { count: invoices.length, balance, paid };
  }, [invoices]);

  const currency = invoices[0]?.currency ?? detail?.invoice.currency ?? "AFN";
  const canSubmitWalkIn =
    Boolean(walkInCustomerId) &&
    walkInLines.length > 0 &&
    walkInLines.every((line) => line.serviceId && Number(line.quantity) > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cashier Desk</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Collect payments, split tender, apply discounts and issue receipts.
          </p>
        </div>
        <Button onClick={openWalkIn} className="gap-2">
          <UserPlus className="size-4" />
          Walk-in invoice
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Open invoices</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{stats.count}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Outstanding</p>
            <p className="text-2xl font-bold tabular-nums mt-1">
              {formatMoney({ amountMinor: stats.balance, currency })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Collected on queue</p>
            <p className="text-2xl font-bold tabular-nums mt-1">
              {formatMoney({ amountMinor: stats.paid, currency })}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Banknote className="size-4" />
                Payment queue
              </CardTitle>
              <CardDescription>Search by patient, MRN, phone or invoice number.</CardDescription>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search invoices"
                className="pl-9 w-full sm:w-72"
                aria-label="Search invoices"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {error && <p className="text-sm text-destructive mb-4">{error}</p>}
          {loading ? (
            <p className="text-sm text-muted-foreground py-10 text-center">Loading queue...</p>
          ) : invoices.length === 0 ? (
            <div className="text-center py-12">
              <Receipt className="size-10 mx-auto text-muted-foreground/50" />
              <p className="font-medium mt-3">No unpaid invoices</p>
              <p className="text-sm text-muted-foreground mt-1">The cashier queue is clear.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-3 pr-4 font-medium">Invoice</th>
                    <th className="py-3 pr-4 font-medium">Patient</th>
                    <th className="py-3 pr-4 font-medium text-right">Total</th>
                    <th className="py-3 pr-4 font-medium text-right">Balance</th>
                    <th className="py-3 pr-4 font-medium">Status</th>
                    <th className="py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-border/60 last:border-0">
                      <td className="py-3 pr-4 font-medium">{invoice.number}</td>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{invoice.ownerName}</p>
                        <p className="text-xs text-muted-foreground">
                          {invoice.ownerMrn ?? invoice.ownerPhone ?? "Walk-in"}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-right tabular-nums">
                        {formatMoney({ amountMinor: invoice.totalMinor, currency: invoice.currency })}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold tabular-nums text-rose-600">
                        {formatMoney({ amountMinor: invoice.balanceMinor, currency: invoice.currency })}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="secondary">{invoice.status.replace("_", " ")}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => void openInvoice(invoice.id)}>
                          Collect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Sheet open={Boolean(selectedId)} onOpenChange={(open) => !open && closeDetail()}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{detail ? `Invoice ${detail.invoice.number}` : "Invoice"}</SheetTitle>
            <SheetDescription>
              {detail ? `${detail.invoice.ownerName} Â· ${detail.invoice.ownerMrn ?? "Walk-in"}` : "Loading invoice"}
            </SheetDescription>
          </SheetHeader>

          {detailLoading && <p className="text-sm text-muted-foreground py-10 text-center">Loading invoice...</p>}
          {detailError && <p className="text-sm text-destructive py-6">{detailError}</p>}
          {detail && (
            <div className="space-y-5 px-4 pb-6">
              <div className="rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Balance due</p>
                    <p className="text-2xl font-bold tabular-nums mt-1">
                      {formatMoney({ amountMinor: detail.invoice.balanceMinor, currency: detail.invoice.currency })}
                    </p>
                  </div>
                  <Badge variant={detail.invoice.balanceMinor > 0 ? "destructive" : "default"}>
                    {detail.invoice.status.replace("_", " ")}
                  </Badge>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Total</p>
                    <p className="font-semibold tabular-nums">
                      {formatMoney({ amountMinor: detail.invoice.totalMinor, currency: detail.invoice.currency })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Paid</p>
                    <p className="font-semibold tabular-nums">
                      {formatMoney({ amountMinor: detail.invoice.paidMinor, currency: detail.invoice.currency })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Discount</p>
                    <p className="font-semibold tabular-nums">
                      {formatMoney({ amountMinor: detail.invoice.discountMinor, currency: detail.invoice.currency })}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-accent/30">
                    <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-2 px-3 font-medium">Service</th>
                      <th className="py-2 px-3 font-medium text-right">Qty</th>
                      <th className="py-2 px-3 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.map((line) => (
                      <tr key={line.id} className="border-t border-border/60">
                        <td className="py-2 px-3">
                          <p className="font-medium">{line.description}</p>
                          {line.department && <p className="text-xs text-muted-foreground">{line.department}</p>}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">{line.quantity}</td>
                        <td className="py-2 px-3 text-right font-semibold tabular-nums">
                          {formatMoney({ amountMinor: line.lineTotalMinor, currency: detail.invoice.currency })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {detail.receipts.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">Receipts</p>
                  {detail.receipts.map((receipt) => (
                    <div key={receipt.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                      <span>{receipt.receiptNo}</span>
                      <span className="tabular-nums">
                        {formatMoney({ amountMinor: receipt.amountMinor, currency: detail.invoice.currency })}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {receiptNotice && <p className="text-sm text-emerald-600">{receiptNotice}</p>}

              {detail.invoice.balanceMinor > 0 && canCollect && (
                <div className="rounded-xl border border-border p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">Take payment</p>
                    <Button variant="outline" size="sm" onClick={addPaymentRow} className="gap-1.5">
                      <Plus className="size-3.5" />
                      Split
                    </Button>
                  </div>
                  {paymentDrafts.map((draft, index) => (
                    <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <Select
                        value={draft.method}
                        onValueChange={(value: PaymentMethod) => updatePayment(index, { method: value })}
                      >
                        <SelectTrigger aria-label={`Payment method ${index + 1}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(Object.keys(METHOD_LABELS) as PaymentMethod[]).map((method) => (
                            <SelectItem key={method} value={method}>
                              {METHOD_LABELS[method]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.amount}
                        onChange={(event) => updatePayment(index, { amount: event.target.value })}
                        placeholder="Amount"
                        aria-label={`Payment amount ${index + 1}`}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removePayment(index)}
                        disabled={paymentDrafts.length === 1}
                      >
                        Remove
                      </Button>
                      <Input
                        value={draft.reference}
                        onChange={(event) => updatePayment(index, { reference: event.target.value })}
                        placeholder="Reference (optional)"
                        className="sm:col-span-2"
                        aria-label={`Payment reference ${index + 1}`}
                      />
                      {draft.method === "cash" && (
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={draft.received}
                          onChange={(event) => updatePayment(index, { received: event.target.value })}
                          placeholder="Cash received"
                          aria-label={`Cash received ${index + 1}`}
                        />
                      )}
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Tender total</span>
                    <span className="font-semibold tabular-nums">
                      {formatMoney({
                        amountMinor: paymentDrafts.reduce((sum, draft) => sum + paymentAmount(draft, factor), 0),
                        currency: detail.invoice.currency,
                      })}
                    </span>
                  </div>
                  {collectError && <p className="text-sm text-destructive">{collectError}</p>}
                  <Button onClick={() => void collect()} disabled={collecting} className="w-full">
                    {collecting ? "Recording..." : "Record payment & issue receipt"}
                  </Button>
                </div>
              )}

              {detail.invoice.balanceMinor > 0 && canDiscount && (
                <div className="rounded-xl border border-border p-4 space-y-3">
                  <p className="font-semibold">Apply discount</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={discountAmount}
                      onChange={(event) => setDiscountAmount(event.target.value)}
                      placeholder="Discount amount"
                      aria-label="Discount amount"
                    />
                    <Input
                      value={discountReason}
                      onChange={(event) => setDiscountReason(event.target.value)}
                      placeholder="Reason"
                      aria-label="Discount reason"
                    />
                  </div>
                  {discountError && <p className="text-sm text-destructive">{discountError}</p>}
                  <Button variant="outline" onClick={() => void applyDiscount()} disabled={discounting}>
                    {discounting ? "Applying..." : "Apply discount"}
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {canPrint && (
                  <>
                    <Button variant="outline" onClick={printCurrentInvoice} className="gap-2">
                      <Printer className="size-4" />
                      Print invoice
                    </Button>
                    {detail.receipts.length > 0 && (
                      <Button variant="outline" onClick={printLatestReceipt} className="gap-2">
                        <Printer className="size-4" />
                        Print receipt
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={walkInOpen} onOpenChange={setWalkInOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Walk-in invoice</DialogTitle>
            <DialogDescription>Create a customer, add services and issue an invoice.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="walkin-name">Customer name</Label>
                <Input
                  id="walkin-name"
                  value={walkInName}
                  onChange={(event) => setWalkInName(event.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="walkin-phone">Phone</Label>
                <div className="flex gap-2">
                  <Input
                    id="walkin-phone"
                    value={walkInPhone}
                    onChange={(event) => setWalkInPhone(event.target.value)}
                    placeholder="Phone number"
                  />
                  <Button variant="outline" onClick={() => void createCustomer()}>
                    Create
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Find existing customer</Label>
              <Input
                value={walkInQuery}
                onChange={(event) => setWalkInQuery(event.target.value)}
                placeholder="Search by name or phone"
                aria-label="Search walk-in customers"
              />
              <div className="max-h-32 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                {walkInCustomers.length === 0 ? (
                  <p className="p-3 text-sm text-muted-foreground">No customers found.</p>
                ) : (
                  walkInCustomers.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => setWalkInCustomerId(customer.id)}
                      className={`flex w-full items-center justify-between p-3 text-left text-sm hover:bg-accent/40 ${
                        walkInCustomerId === customer.id ? "bg-accent/60" : ""
                      }`}
                    >
                      <span className="font-medium">{customer.fullName}</span>
                      <span className="text-muted-foreground">{customer.phone ?? "No phone"}</span>
                    </button>
                  ))
                )}
              </div>
              {walkInCustomerId && (
                <p className="text-xs text-emerald-600">Selected customer is ready for invoicing.</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Services</Label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWalkInLines((lines) => [...lines, { serviceId: "", quantity: "1" }])}
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" />
                  Add line
                </Button>
              </div>
              {walkInLines.map((line, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[1fr_100px_auto]">
                  <Select
                    value={line.serviceId}
                    onValueChange={(value) => updateLine(index, { serviceId: value })}
                  >
                    <SelectTrigger aria-label={`Service ${index + 1}`}>
                      <SelectValue placeholder="Select service" />
                    </SelectTrigger>
                    <SelectContent>
                      {walkInServices.map((service) => (
                        <SelectItem key={service.id} value={service.id}>
                          {service.name} Â· {formatMoney({ amountMinor: service.unitPriceMinor, currency: service.currency })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min="1"
                    value={line.quantity}
                    onChange={(event) => updateLine(index, { quantity: event.target.value })}
                    aria-label={`Quantity ${index + 1}`}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setWalkInLines((lines) => lines.filter((_, lineIndex) => lineIndex !== index))}
                    disabled={walkInLines.length === 1}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>

            {walkInError && <p className="text-sm text-destructive">{walkInError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWalkInOpen(false)} disabled={walkInSaving}>
              Cancel
            </Button>
            <Button onClick={() => void submitWalkIn()} disabled={walkInSaving || !canSubmitWalkIn}>
              {walkInSaving ? "Creating..." : "Create invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
