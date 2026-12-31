"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useAutoRefresh } from "@/lib/hooks/use-auto-refresh";
import {
  addLabTestAction,
  createWalkInLabOrderAction,
  saveLabResultAction,
} from "@/app/app/lab-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageToast } from "@/lib/notify";
import type { LabOrderViewRow, LabTestRow } from "@/server/hospital/lab";

export function LabView({
  orders,
  tests,
}: {
  orders: LabOrderViewRow[];
  tests: LabTestRow[];
}) {
  const router = useRouter();
  useAutoRefresh();
  const [tab, setTab] = useState<"orders" | "walkin" | "catalog">("orders");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);

  // Walk-in state
  const [walkName, setWalkName] = useState("");
  const [walkAge, setWalkAge] = useState("25");
  const [walkSex, setWalkSex] = useState<"male" | "female">("male");
  const [walkTests, setWalkTests] = useState<string[]>([]);

  // Catalog state
  const [testCat, setTestCat] = useState<"lab" | "radiology">("lab");
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [editTestCat, setEditTestCat] = useState<"lab" | "radiology">("lab");

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Lab &amp; Radiology</span>
            </div>
            <h1 className="hero-title">Lab &amp; Radiology</h1>
            <p className="hero-subtitle">Outpatient &amp; walk-in orders require cashier payment before entering results. Written results only — no attachments.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-lg border border-white/20 bg-white/10 p-1 gap-1">
              <Button
                type="button"
                size="sm"
                variant={tab === "orders" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("orders")}
              >
                Orders ({orders.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === "walkin" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("walkin")}
              >
                Walk-in Order
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === "catalog" ? "default" : "ghost"}
                className="text-white hover:bg-white/20"
                onClick={() => setTab("catalog")}
              >
                Tests &amp; Prices ({tests.length})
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

      {tab === "orders" ? (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-muted-foreground">
                No lab or radiology orders yet.
              </CardContent>
            </Card>
          ) : (
            orders.map((ord) => (
              <Card key={ord.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">
                        {ord.patientName}{" "}
                        {ord.patientMrn ? `(${ord.patientMrn})` : "(Walk-in)"}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        Age: {ord.ageYears ?? "—"} · Sex: {ord.sex ?? "—"} · Bill:{" "}
                        <span className="font-mono">{ord.billNo || "—"}</span> (
                        <strong>{ord.billStatus}</strong>) · Order: <strong>{ord.status}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          window.open(`/app/print/test-request/${ord.id}`, "_blank")
                        }
                      >
                        Print Test Slip
                      </Button>
                      {ord.isWalkIn ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            window.open(`/app/print/lab-walkin/${ord.id}`, "_blank")
                          }
                        >
                          Print Walk-in Slip
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => window.open(`/app/print/lab/${ord.id}`, "_blank")}
                      >
                        Print Report
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {ord.items.map((item) => (
                    <LabResultRow
                      key={item.id}
                      orderId={ord.id}
                      item={item}
                      pending={pending}
                      onSave={async (text) => {
                        setMessage(null);
                        const res = await saveLabResultAction(ord.id, item.id, text);
                        if (!res.ok) setMessage({ type: "err", text: res.error });
                        else {
                          setMessage({ type: "ok", text: `Saved ${item.testName} result.` });
                          router.refresh();
                        }
                      }}
                    />
                  ))}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {tab === "walkin" ? (
        <Card>
          <CardHeader>
            <CardTitle>Walk-in Test Order (No Registration)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Customer Name *</Label>
                <Input
                  value={walkName}
                  onChange={(e) => setWalkName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Age *</Label>
                <Input
                  type="number"
                  min={0}
                  max={150}
                  value={walkAge}
                  onChange={(e) => setWalkAge(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Sex *</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={walkSex === "male" ? "default" : "outline"}
                    onClick={() => setWalkSex("male")}
                  >
                    Male
                  </Button>
                  <Button
                    type="button"
                    variant={walkSex === "female" ? "default" : "outline"}
                    onClick={() => setWalkSex("female")}
                  >
                    Female
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Select Tests</Label>
              <div className="flex flex-wrap gap-2">
                {tests.map((t) => {
                  const active = walkTests.includes(t.id);
                  return (
                    <Button
                      key={t.id}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      onClick={() =>
                        setWalkTests((prev) =>
                          active ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                        )
                      }
                    >
                      {t.name} ({t.category}, {t.price_minor} AFN)
                    </Button>
                  );
                })}
              </div>
            </div>

            <Button
              type="button"
              disabled={pending || !walkName.trim() || walkTests.length === 0}
              onClick={() => {
                setMessage(null);
                startTransition(async () => {
                  const res = await createWalkInLabOrderAction({
                    name: walkName,
                    age: Number(walkAge),
                    sex: walkSex,
                    testIds: walkTests,
                  });
                  if (!res.ok) setMessage({ type: "err", text: res.error });
                  else {
                    setMessage({
                      type: "ok",
                      text: `Walk-in order created. Bill ${res.billNo} — please pay at cashier.`,
                    });
                    setWalkName("");
                    setWalkTests([]);
                    router.refresh();
                  }
                });
              }}
            >
              Send to Cashier
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {tab === "catalog" ? (
        <Card>
          <CardHeader>
            <CardTitle>Test Catalog & Prices</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              action={(fd) => {
                setMessage(null);
                startTransition(async () => {
                  const res = await addLabTestAction(fd);
                  if (!res.ok) setMessage({ type: "err", text: res.error });
                  else {
                    setMessage({ type: "ok", text: "Test added." });
                    router.refresh();
                  }
                });
              }}
              className="space-y-3 border-b border-border pb-4"
            >
              <input type="hidden" name="category" value={testCat} />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={testCat === "lab" ? "default" : "outline"}
                  onClick={() => setTestCat("lab")}
                >
                  Lab
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={testCat === "radiology" ? "default" : "outline"}
                  onClick={() => setTestCat("radiology")}
                >
                  Radiology
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <Input name="name" placeholder="Test name" required />
                <Input name="priceMinor" type="number" min={0} placeholder="Price AFN" required />
                <Input name="unit" placeholder="Unit (optional)" />
                <Input name="normalRange" placeholder="Normal range" />
              </div>
              <Button type="submit" disabled={pending}>
                Add Test
              </Button>
            </form>

            <div className="space-y-2">
              {tests.map((t) =>
                editingTestId === t.id ? (
                  <form
                    key={t.id}
                    action={(fd) => {
                      setMessage(null);
                      startTransition(async () => {
                        const res = await addLabTestAction(fd);
                        if (!res.ok) setMessage({ type: "err", text: res.error });
                        else {
                          setMessage({ type: "ok", text: "Test updated." });
                          setEditingTestId(null);
                          router.refresh();
                        }
                      });
                    }}
                    className="space-y-3 rounded border border-primary bg-primary/5 p-3"
                  >
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="category" value={editTestCat} />
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={editTestCat === "lab" ? "default" : "outline"}
                        onClick={() => setEditTestCat("lab")}
                      >
                        Lab
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={editTestCat === "radiology" ? "default" : "outline"}
                        onClick={() => setEditTestCat("radiology")}
                      >
                        Radiology
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-4">
                      <Input name="name" defaultValue={t.name} required />
                      <Input
                        name="priceMinor"
                        type="number"
                        min={0}
                        defaultValue={t.price_minor}
                        required
                      />
                      <Input name="unit" defaultValue={t.unit} placeholder="Unit (optional)" />
                      <Input name="normalRange" defaultValue={t.normal_range} placeholder="Normal range" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" size="sm" disabled={pending}>
                        Save Test
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => setEditingTestId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2.5 text-sm"
                  >
                    <span>
                      <strong>{t.name}</strong> ({t.category}) · {t.unit || "—"} · Range:{" "}
                      {t.normal_range || "—"}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-semibold">{t.price_minor} AFN</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                          setMessage(null);
                          setEditTestCat(t.category === "radiology" ? "radiology" : "lab");
                          setEditingTestId(t.id);
                        }}
                      >
                        Edit
                      </Button>
                    </span>
                  </div>
                ),
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function LabResultRow({
  item,
  pending,
  onSave,
}: {
  orderId: string;
  item: LabOrderViewRow["items"][number];
  pending: boolean;
  onSave: (resultText: string) => Promise<void>;
}) {
  const [val, setVal] = useState(item.result);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2.5 text-sm">
      <div>
        <div className="font-medium">
          {item.testName} ({item.category})
        </div>
        <div className="text-xs text-muted-foreground">
          Normal: {item.normalRange || "—"} {item.unit} · Status: {item.status}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="Enter result / findings..."
          className="w-60"
        />
        <Button type="button" size="sm" disabled={pending} onClick={() => onSave(val)}>
          Save Result
        </Button>
      </div>
    </div>
  );
}
