"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck, Plus, XCircle } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { InventoryItem } from "@/features/inventory/inventory-types";
import {
  createStockCountAction,
  createStockRequestAction,
  decideStockRequestAction,
  listStockRequestsAndCountsAction,
} from "@/features/inventory/requisition-actions";
import { useAppStore } from "@/store/app-store";

export function StockRequestsAndCountsPanel({
  items,
  canAdjust,
}: {
  items: InventoryItem[];
  canAdjust: boolean;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useAppStore();

  const { data, isLoading } = useQuery({
    queryKey: ["inventory", "requests-and-counts"],
    queryFn: () => listStockRequestsAndCountsAction(),
    staleTime: 20_000,
  });

  const [department, setDepartment] = useState("Pharmacy");
  const [reqItemId, setReqItemId] = useState(items[0]?.id ?? "");
  const [reqQty, setReqQty] = useState("10");
  const [countItemId, setCountItemId] = useState(items[0]?.id ?? "");
  const [countedQty, setCountedQty] = useState("0");
  const [countReason, setCountReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleCreateRequest = async () => {
    if (!reqItemId) return;
    setSubmitting(true);
    const res = await createStockRequestAction({
      department,
      itemId: reqItemId,
      requestedQty: Number(reqQty) || 1,
    });
    setSubmitting(false);
    if (!res.ok) {
      pushToast({ title: "Request failed", description: res.error, variant: "danger" });
      return;
    }
    pushToast({ title: "Stock request created", description: res.requestNo, variant: "success" });
    await queryClient.invalidateQueries({ queryKey: ["inventory", "requests-and-counts"] });
  };

  const handleDecision = async (requestId: string, decision: "approved" | "issued" | "rejected") => {
    const rejectReason = decision === "rejected" ? "Insufficient stock or invalid request" : undefined;
    const res = await decideStockRequestAction({ requestId, decision, rejectReason });
    if (!res.ok) {
      pushToast({ title: "Update failed", description: res.error, variant: "danger" });
      return;
    }
    pushToast({ title: `Request ${decision}`, variant: "success" });
    await queryClient.invalidateQueries({ queryKey: ["inventory", "requests-and-counts"] });
  };

  const handleCreateCount = async () => {
    if (!countItemId) return;
    const item = items.find((i) => i.id === countItemId);
    setSubmitting(true);
    const res = await createStockCountAction({
      itemId: countItemId,
      systemQty: item?.stock ?? 0,
      countedQty: Number(countedQty) || 0,
      reason: countReason.trim() || undefined,
    });
    setSubmitting(false);
    if (!res.ok) {
      pushToast({ title: "Count failed", description: res.error, variant: "danger" });
      return;
    }
    pushToast({ title: "Stock count recorded", description: res.countNo, variant: "success" });
    setCountReason("");
    await queryClient.invalidateQueries({ queryKey: ["inventory", "requests-and-counts"] });
  };

  const requests = data?.ok ? data.requests : [];
  const counts = data?.ok ? data.counts : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card className="p-5 space-y-4 border-border/60">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-foreground">Department Stock Requests</h3>
            <p className="text-xs text-muted-foreground">
              Lab, Pharmacy, and Nursing requisitions from central Inventory
            </p>
          </div>
          <Badge variant="outline">{requests.length}</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <Label className="text-xs">Department</Label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full h-9 mt-1 px-2.5 rounded-md border border-border bg-card text-sm"
            >
              <option value="Pharmacy">Pharmacy</option>
              <option value="Laboratory">Laboratory</option>
              <option value="Nursing">Nursing</option>
              <option value="Radiology">Radiology</option>
              <option value="Emergency">Emergency</option>
            </select>
          </div>
          <div>
            <Label className="text-xs">Item</Label>
            <select
              value={reqItemId}
              onChange={(e) => setReqItemId(e.target.value)}
              className="w-full h-9 mt-1 px-2.5 rounded-md border border-border bg-card text-sm"
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.stock})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label className="text-xs">Qty</Label>
              <Input
                type="number"
                min={1}
                value={reqQty}
                onChange={(e) => setReqQty(e.target.value)}
                className="h-9 mt-1"
              />
            </div>
            <Button
              size="sm"
              className="h-9 bg-brand-600 hover:bg-brand-700"
              disabled={submitting || !reqItemId}
              onClick={() => void handleCreateRequest()}
            >
              <Plus className="h-4 w-4 mr-1" /> Request
            </Button>
          </div>
        </div>

        <div className="divide-y divide-border/60 max-h-72 overflow-y-auto">
          {isLoading ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Loading requests...</p>
          ) : requests.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No department stock requests yet.</p>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">
                    {r.requestNo} · {r.department}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.totalQty} units · {r.status}
                  </p>
                </div>
                {canAdjust && r.status === "pending" ? (
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-emerald-600"
                      onClick={() => void handleDecision(r.id, "issued")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Issue
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-rose-600"
                      onClick={() => void handleDecision(r.id, "rejected")}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Badge variant="outline" className="capitalize">
                    {r.status}
                  </Badge>
                )}
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="p-5 space-y-4 border-border/60">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-foreground">Stock Counts & Variance</h3>
            <p className="text-xs text-muted-foreground">
              Compare physical count against system stock
            </p>
          </div>
          <Badge variant="outline">{counts.length}</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <Label className="text-xs">Item</Label>
            <select
              value={countItemId}
              onChange={(e) => setCountItemId(e.target.value)}
              className="w-full h-9 mt-1 px-2.5 rounded-md border border-border bg-card text-sm"
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} (Sys: {item.stock})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label className="text-xs">Counted Qty</Label>
            <Input
              type="number"
              min={0}
              value={countedQty}
              onChange={(e) => setCountedQty(e.target.value)}
              className="h-9 mt-1"
            />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label className="text-xs">Reason</Label>
              <Input
                value={countReason}
                onChange={(e) => setCountReason(e.target.value)}
                placeholder="Cycle count"
                className="h-9 mt-1"
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-9"
              disabled={submitting || !canAdjust || !countItemId}
              onClick={() => void handleCreateCount()}
            >
              <ClipboardCheck className="h-4 w-4 mr-1" /> Record
            </Button>
          </div>
        </div>

        <div className="divide-y divide-border/60 max-h-72 overflow-y-auto">
          {counts.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No stock counts recorded yet.</p>
          ) : (
            counts.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{c.countNo}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(c.createdAt).toLocaleDateString()} · {c.notes || "Cycle count"}
                  </p>
                </div>
                <Badge
                  variant={c.totalVariance === 0 ? "outline" : "destructive"}
                  className="tabular-nums"
                >
                  Variance: {c.totalVariance >= 0 ? `+${c.totalVariance}` : c.totalVariance}
                </Badge>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
