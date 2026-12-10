"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Lock, Plus, RefreshCw, XCircle } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  closeCashShiftAction,
  createExchangeRateAction,
  createExpenseCategoryAction,
  decideCreditNoteAction,
  getFinanceCompletionSnapshotAction,
  openCashShiftAction,
} from "@/features/finance/completion-actions";
import { formatMoney } from "@/lib/money";
import { useAppStore } from "@/store/app-store";

export function FinanceCompletionPanel({ currency }: { currency: string }) {
  const queryClient = useQueryClient();
  const { pushToast } = useAppStore();

  const { data, isLoading } = useQuery({
    queryKey: ["finance", "completion"],
    queryFn: () => getFinanceCompletionSnapshotAction(),
    staleTime: 20_000,
  });

  const [openingFloat, setOpeningFloat] = useState("0");
  const [countedCash, setCountedCash] = useState("0");
  const [quoteCurrency, setQuoteCurrency] = useState("USD");
  const [rateNumerator, setRateNumerator] = useState("70");
  const [categoryName, setCategoryName] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["finance", "completion"] });

  const handleOpenShift = async () => {
    setBusy(true);
    const res = await openCashShiftAction({
      openingFloatMinor: Math.round((Number(openingFloat) || 0) * 100),
      currency,
    });
    setBusy(false);
    if (!res.ok) {
      pushToast({ title: "Shift error", description: res.error, variant: "danger" });
      return;
    }
    pushToast({ title: "Cash shift opened", variant: "success" });
    await refresh();
  };

  const handleCloseShift = async (shiftId: string) => {
    setBusy(true);
    const res = await closeCashShiftAction({
      shiftId,
      countedCashMinor: Math.round((Number(countedCash) || 0) * 100),
    });
    setBusy(false);
    if (!res.ok) {
      pushToast({ title: "Close failed", description: res.error, variant: "danger" });
      return;
    }
    pushToast({
      title: "Cash shift closed",
      description: `Variance: ${formatMoney({ amountMinor: res.varianceMinor, currency })}`,
      variant: res.varianceMinor === 0 ? "success" : "warning",
    });
    await refresh();
  };

  const handleCreditNoteDecision = async (
    creditNoteId: string,
    decision: "approved" | "rejected",
  ) => {
    const res = await decideCreditNoteAction({ creditNoteId, decision });
    if (!res.ok) {
      pushToast({ title: "Decision failed", description: res.error, variant: "danger" });
      return;
    }
    pushToast({ title: `Credit note ${decision}`, variant: "success" });
    await refresh();
  };

  const handleSaveRate = async () => {
    setBusy(true);
    const res = await createExchangeRateAction({
      baseCurrency: currency,
      quoteCurrency,
      rateNumerator: Number(rateNumerator) || 1,
      rateDenominator: 1,
    });
    setBusy(false);
    if (!res.ok) {
      pushToast({ title: "Rate error", description: res.error, variant: "danger" });
      return;
    }
    pushToast({ title: "Exchange rate saved", variant: "success" });
    await refresh();
  };

  const handleAddCategory = async () => {
    if (!categoryName.trim()) return;
    setBusy(true);
    const res = await createExpenseCategoryAction({ name: categoryName.trim(), approvalThresholdMinor: 0 });
    setBusy(false);
    if (!res.ok) {
      pushToast({ title: "Category error", description: res.error, variant: "danger" });
      return;
    }
    setCategoryName("");
    pushToast({ title: "Expense category added", variant: "success" });
    await refresh();
  };

  if (isLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Loading shifts, credit notes & rates...</p>;
  }

  const shifts = data?.ok ? data.cashShifts : [];
  const creditNotes = data?.ok ? data.creditNotes : [];
  const deposits = data?.ok ? data.patientDeposits : [];
  const rates = data?.ok ? data.exchangeRates : [];
  const categories = data?.ok ? data.expenseCategories : [];
  const supplierPayments = data?.ok ? data.supplierPayments : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4 border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-foreground">Cashier Shifts & Close</h3>
              <p className="text-xs text-muted-foreground">Open float, close with counted cash, and variance</p>
            </div>
            <Badge variant="outline">{shifts.length}</Badge>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label className="text-xs">Opening Float ({currency})</Label>
              <Input
                type="number"
                min={0}
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="h-9 mt-1"
              />
            </div>
            <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" disabled={busy} onClick={() => void handleOpenShift()}>
              <Plus className="h-4 w-4 mr-1" /> Open Shift
            </Button>
          </div>
          <div className="divide-y divide-border/60 max-h-60 overflow-y-auto">
            {shifts.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{s.shift_no} · {s.status}</p>
                  <p className="text-xs text-muted-foreground">
                    Expected: {formatMoney({ amountMinor: s.expected_cash_minor, currency: s.currency })}
                    {s.variance_minor !== null ? ` · Variance: ${formatMoney({ amountMinor: s.variance_minor, currency: s.currency })}` : ""}
                  </p>
                </div>
                {s.status === "open" ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={0}
                      value={countedCash}
                      onChange={(e) => setCountedCash(e.target.value)}
                      className="h-8 w-24 text-xs"
                      placeholder="Counted"
                    />
                    <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => void handleCloseShift(s.id)}>
                      <Lock className="h-3.5 w-3.5 mr-1" /> Close
                    </Button>
                  </div>
                ) : (
                  <Badge variant="outline">{s.status}</Badge>
                )}
              </div>
            ))}
            {shifts.length === 0 && (
              <p className="py-4 text-center text-xs text-muted-foreground">No cashier shifts recorded.</p>
            )}
          </div>
        </Card>

        <Card className="p-5 space-y-4 border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-foreground">Credit Notes & Refunds</h3>
              <p className="text-xs text-muted-foreground">Creator cannot approve (separation of duties)</p>
            </div>
            <Badge variant="outline">{creditNotes.length}</Badge>
          </div>
          <div className="divide-y divide-border/60 max-h-64 overflow-y-auto">
            {creditNotes.map((cn) => (
              <div key={cn.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">
                    {cn.credit_note_no ?? cn.id.slice(0, 8)} · {formatMoney({ amountMinor: cn.amount_minor, currency: cn.currency })}
                  </p>
                  <p className="text-xs text-muted-foreground">{cn.reason}</p>
                </div>
                {cn.status === "pending" ? (
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-emerald-600" onClick={() => void handleCreditNoteDecision(cn.id, "approved")}>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-rose-600" onClick={() => void handleCreditNoteDecision(cn.id, "rejected")}>
                      <XCircle className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Badge variant="outline">{cn.status}</Badge>
                )}
              </div>
            ))}
            {creditNotes.length === 0 && (
              <p className="py-4 text-center text-xs text-muted-foreground">No credit notes pending or recorded.</p>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 space-y-3 border-border/60">
          <h3 className="font-semibold text-foreground">Exchange Rates</h3>
          <div className="flex items-end gap-2">
            <div>
              <Label className="text-xs">Quote</Label>
              <Input value={quoteCurrency} onChange={(e) => setQuoteCurrency(e.target.value.toUpperCase())} className="h-8 w-20 mt-1" maxLength={3} />
            </div>
            <div className="flex-1">
              <Label className="text-xs">Rate (1 {quoteCurrency} in {currency})</Label>
              <Input type="number" min={1} value={rateNumerator} onChange={(e) => setRateNumerator(e.target.value)} className="h-8 mt-1" />
            </div>
            <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => void handleSaveRate()}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Save
            </Button>
          </div>
          <div className="text-xs text-muted-foreground space-y-1">
            {rates.map((r) => (
              <p key={r.id}>
                1 {r.quote_currency} = {r.rate_numerator}/{r.rate_denominator} {r.base_currency}
              </p>
            ))}
            {rates.length === 0 && <p>No active exchange rates configured.</p>}
          </div>
        </Card>

        <Card className="p-5 space-y-3 border-border/60">
          <h3 className="font-semibold text-foreground">Expense Categories</h3>
          <div className="flex items-end gap-2">
            <Input
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="e.g. Utilities, Medical Gases"
              className="h-8"
            />
            <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => void handleAddCategory()}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <Badge key={c.id} variant="outline">{c.name}</Badge>
            ))}
            {categories.length === 0 && <p className="text-xs text-muted-foreground">No custom categories yet.</p>}
          </div>
        </Card>

        <Card className="p-5 space-y-3 border-border/60">
          <h3 className="font-semibold text-foreground">Deposits & Supplier Payables</h3>
          <p className="text-xs text-muted-foreground">
            Active patient deposits: <strong>{deposits.length}</strong>
          </p>
          <p className="text-xs text-muted-foreground">
            Recorded supplier payments: <strong>{supplierPayments.length}</strong>
          </p>
        </Card>
      </div>
    </div>
  );
}
