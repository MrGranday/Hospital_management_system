"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useAutoRefresh } from "@/lib/hooks/use-auto-refresh";
import {
  addMedicineAction,
  adjustPrescriptionStockAction,
  createWalkInSaleAction,
  dispensePrescriptionAction,
  handOverWalkInSaleAction,
  receiveStockAction,
} from "@/app/app/pharmacy-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageToast } from "@/lib/notify";
import type { PharmacyPageData } from "@/server/hospital/pharmacy";

export function PharmacyView({ initial }: { initial: PharmacyPageData }) {
  const router = useRouter();
  useAutoRefresh();
  const [tab, setTab] = useState<"rx" | "walkin" | "stock">("rx");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);

  // Walk-in sale state
  const [walkName, setWalkName] = useState("");
  const [walkPhone, setWalkPhone] = useState("");
  const [walkCart, setWalkCart] = useState<Array<{ itemId: string; name: string; quantity: number }>>([]);
  const [receiveItemId, setReceiveItemId] = useState<string>(initial.medicines[0]?.id ?? "");

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Pharmacy</span>
            </div>
            <h1 className="hero-title">Pharmacy</h1>
            <p className="hero-subtitle">Payment at cashier is required before handover. Expired medicine is blocked. Stock reduces at handover after payment.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-lg border border-white/20 bg-white/10 p-1 gap-1">
              <Button
                type="button"
                size="sm"
                variant={tab === "rx" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("rx")}
              >
                Prescriptions ({initial.prescriptions.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === "walkin" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("walkin")}
              >
                Walk-in Sales ({initial.walkInSales.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === "stock" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("stock")}
              >
                Medicines &amp; Stock ({initial.medicines.length})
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

      {tab === "rx" ? (
        <div className="space-y-3">
          {initial.prescriptions.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-muted-foreground">
                No prescriptions yet.
              </CardContent>
            </Card>
          ) : (
            initial.prescriptions.map((rx) => (
              <Card key={rx.id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">
                        {rx.patientName} ({rx.patientMrn})
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Bill {rx.billNo || "—"}: <strong>{rx.billStatus}</strong> · Rx Status:{" "}
                        <strong>{rx.status}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {rx.status !== "dispensed" &&
                      rx.status !== "cancelled" &&
                      rx.billStatus === "unpaid" &&
                      rx.items.some((i) => i.medicine_id && i.status === "pending") ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => {
                            if (
                              !window.confirm(
                                "Reduce this prescription and bill to only the medicine available in stock?",
                              )
                            ) {
                              return;
                            }
                            setMessage(null);
                            startTransition(async () => {
                              const res = await adjustPrescriptionStockAction(rx.id);
                              if (!res.ok) setMessage({ type: "err", text: res.error });
                              else {
                                setMessage({
                                  type: "ok",
                                  text:
                                    res.reduced === 0 && res.removed === 0
                                      ? "All prescribed quantities are in stock. Bill unchanged."
                                      : `Bill adjusted: ${res.reduced} item(s) reduced, ${res.removed} removed. New total ${res.newTotalMinor} AFN.`,
                                });
                                router.refresh();
                              }
                            });
                          }}
                        >
                          Bill Available Stock Only
                        </Button>
                      ) : null}
                      {rx.status !== "dispensed" && rx.status !== "cancelled" ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending}
                          onClick={() => {
                            setMessage(null);
                            startTransition(async () => {
                              const res = await dispensePrescriptionAction(rx.id);
                              if (!res.ok) setMessage({ type: "err", text: res.error });
                              else {
                                setMessage({ type: "ok", text: "Prescription dispensed." });
                                router.refresh();
                              }
                            });
                          }}
                        >
                          Hand Over Medicine
                        </Button>
                      ) : rx.status === "dispensed" ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          Dispensed
                        </span>
                      ) : (
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                          Cancelled
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-0.5 border-t border-border pt-2">
                    {rx.items.map((i) => (
                      <div key={i.id}>
                        {i.medicine_name} — {i.dose}, {i.frequency}, {i.days}d (Qty {i.quantity})
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {tab === "walkin" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>New Walk-in Sale</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Customer Name *</Label>
                  <Input
                    value={walkName}
                    onChange={(e) => setWalkName(e.target.value)}
                    placeholder="Customer name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone (optional)</Label>
                  <Input
                    value={walkPhone}
                    onChange={(e) => setWalkPhone(e.target.value)}
                    placeholder="0700..."
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {initial.medicines.map((m) => (
                  <Button
                    key={m.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setWalkCart((prev) => {
                        const ex = prev.find((x) => x.itemId === m.id);
                        if (ex) {
                          return prev.map((x) =>
                            x.itemId === m.id ? { ...x, quantity: x.quantity + 1 } : x,
                          );
                        }
                        return [...prev, { itemId: m.id, name: m.brand_name, quantity: 1 }];
                      })
                    }
                  >
                    + {m.brand_name} ({m.sale_price_minor} AFN · Stock: {m.validStock})
                  </Button>
                ))}
              </div>

              {walkCart.length > 0 ? (
                <div className="space-y-2 border-t border-border pt-3">
                  {walkCart.map((c) => (
                    <div key={c.itemId} className="flex items-center justify-between text-sm">
                      <span>
                        {c.name} × {c.quantity}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setWalkCart((prev) => prev.filter((x) => x.itemId !== c.itemId))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    disabled={pending || !walkName.trim()}
                    onClick={() => {
                      setMessage(null);
                      startTransition(async () => {
                        const res = await createWalkInSaleAction({
                          name: walkName,
                          phone: walkPhone,
                          items: walkCart.map((c) => ({
                            itemId: c.itemId,
                            quantity: c.quantity,
                          })),
                        });
                        if (!res.ok) setMessage({ type: "err", text: res.error });
                        else {
                          setMessage({
                            type: "ok",
                            text: `Walk-in sale created. Bill ${res.billNo} — customer must pay at cashier.`,
                          });
                          setWalkName("");
                          setWalkPhone("");
                          setWalkCart([]);
                          router.refresh();
                        }
                      });
                    }}
                  >
                    Send to Cashier
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Walk-in Sales Queue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {initial.walkInSales.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-3 text-sm"
                >
                  <div>
                    <div className="font-semibold">
                      {s.walk_in_name} — Bill <span className="font-mono">{s.billNo}</span> (
                      {s.totalMinor} AFN)
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Payment: <strong>{s.billStatus}</strong> · Handover: <strong>{s.status}</strong>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => window.open(`/app/print/walkin/${s.id}`, "_blank")}
                    >
                      Print Slip
                    </Button>
                    {s.status !== "handed_over" ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending || s.billStatus !== "paid"}
                        onClick={() => {
                          setMessage(null);
                          startTransition(async () => {
                            const res = await handOverWalkInSaleAction(s.id);
                            if (!res.ok) setMessage({ type: "err", text: res.error });
                            else {
                              setMessage({ type: "ok", text: "Medicine handed over." });
                              router.refresh();
                            }
                          });
                        }}
                      >
                        Hand Over
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "stock" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Add Medicine</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                action={(fd) => {
                  setMessage(null);
                  startTransition(async () => {
                    const res = await addMedicineAction(fd);
                    if (!res.ok) setMessage({ type: "err", text: res.error });
                    else {
                      setMessage({ type: "ok", text: "Medicine added." });
                      router.refresh();
                    }
                  });
                }}
                className="grid gap-3 sm:grid-cols-3"
              >
                <Input name="brandName" placeholder="Brand name *" required />
                <Input name="genericName" placeholder="Generic name" />
                <Input name="form" placeholder="Form (Tablet, Syrup)" />
                <Input name="strength" placeholder="Strength (500mg)" />
                <Input name="salePriceMinor" type="number" min={0} placeholder="Sale price AFN *" required />
                <Input name="lowStockLevel" type="number" min={0} placeholder="Low stock alert (10)" />
                <div className="sm:col-span-3">
                  <Button type="submit" disabled={pending}>
                    Add Medicine
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Receive Stock Batch</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                action={(fd) => {
                  setMessage(null);
                  startTransition(async () => {
                    const res = await receiveStockAction(fd);
                    if (!res.ok) setMessage({ type: "err", text: res.error });
                    else {
                      setMessage({ type: "ok", text: "Stock batch received." });
                      router.refresh();
                    }
                  });
                }}
                className="space-y-3"
              >
                <input type="hidden" name="itemId" value={receiveItemId} />
                <div className="flex flex-wrap gap-1.5">
                  {initial.medicines.map((m) => (
                    <Button
                      key={m.id}
                      type="button"
                      size="sm"
                      variant={receiveItemId === m.id ? "default" : "outline"}
                      onClick={() => setReceiveItemId(m.id)}
                    >
                      {m.brand_name}
                    </Button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Input name="quantity" type="number" min={1} placeholder="Quantity *" required />
                  <Input name="expiryDate" type="date" required />
                  <Input name="purchasePriceMinor" type="number" min={0} placeholder="Purchase AFN" />
                  <Input name="supplierName" placeholder="Supplier name (text)" />
                </div>
                <Button type="submit" disabled={pending || !receiveItemId}>
                  Receive Stock
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Inventory Status (Low Stock & Expiry)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {initial.medicines.map((m) => {
                const isLow = m.validStock <= m.low_stock_level;
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-3 text-sm"
                  >
                    <div>
                      <span className="font-semibold">{m.brand_name}</span> ({m.generic_name}){" "}
                      {m.form} {m.strength} — {m.sale_price_minor} AFN
                      <div className="text-xs text-muted-foreground">
                        Valid Stock: <strong>{m.validStock}</strong> · Expired Stock:{" "}
                        <strong className={m.expiredStock > 0 ? "text-destructive" : ""}>
                          {m.expiredStock}
                        </strong>{" "}
                        · Nearest Expiry: {m.nearestExpiry ?? "—"}
                      </div>
                    </div>
                    {isLow ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        Low Stock
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
