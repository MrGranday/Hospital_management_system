"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  Warehouse,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { KpiCard, StatusPill } from "@/components/shared/ui-bits";
import type {
  GoodsReceiptRecord,
  InventoryItem,
  InventoryLocation,
  InventorySnapshot,
  InventorySupplier,
  PurchaseOrderRecord,
  PurchaseReturnRecord,
} from "@/features/inventory/inventory-types";
import { STOCK_MOVEMENT_VALUES, STOCK_LOCATION_TYPE_VALUES } from "@/features/inventory/schema";
import {
  approvePurchaseOrderAction,
  approvePurchaseReturnAction,
  completePurchaseReturnAction,
  createInventoryItemAction,
  createInventorySupplierAction,
  createPurchaseOrderAction,
  createPurchaseReturnAction,
  createStockLocationAction,
  getInventorySnapshotAction,
  receiveInventoryStockAction,
  receivePurchaseOrderAction,
  recordInventoryMovementAction,
  updateInventorySupplierAction,
} from "@/features/inventory/workflow-actions";
import { StockRequestsAndCountsPanel } from "./StockRequestsAndCountsPanel";
import { formatMoney, minorUnitsPerMajor, moneyFromMajor } from "@/lib/money";
import { useAppStore } from "@/store/app-store";

const TABS = [
  { key: "items", label: "Items", icon: Package },
  { key: "stock", label: "Stock", icon: Boxes },
  { key: "suppliers", label: "Suppliers", icon: Truck },
  { key: "orders", label: "Purchase Orders", icon: ShoppingCart },
  { key: "receipts", label: "Receipts", icon: ClipboardList },
  { key: "returns", label: "Returns", icon: RotateCcw },
  { key: "requests", label: "Requests & Counts", icon: ClipboardList },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const MOVEMENT_LABELS: Record<string, string> = {
  in: "Stock in",
  out: "Stock out",
  adjustment: "Adjustment",
  expired: "Expired",
  damaged: "Damaged",
};

const PO_LABELS: Record<string, string> = {
  draft: "Draft",
  pending_approval: "Pending approval",
  sent: "Sent",
  approved: "Approved",
  partially_received: "Partially received",
  received: "Received",
  closed: "Closed",
  cancelled: "Cancelled",
};

const RETURN_LABELS: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  approved: "Approved",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

function date(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function when(value: string): string {
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function amount(minor: number, currency: string): string {
  return formatMoney({ amountMinor: minor, currency });
}

function majorFromMinor(minor: number, currency: string): string {
  return String(minor / minorUnitsPerMajor(currency));
}

function expiryDefault(): string {
  const target = new Date();
  target.setFullYear(target.getFullYear() + 1);
  return target.toISOString().slice(0, 10);
}

function statusTone(status: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (["received", "completed", "approved"].includes(status)) return "success";
  if (["cancelled", "rejected"].includes(status)) return "danger";
  if (["partially_received", "pending_approval"].includes(status)) return "warning";
  if (["draft", "closed"].includes(status)) return "neutral";
  return "info";
}

export default function Inventory() {
  const { pushToast, currentPage, setPage } = useAppStore();
  const [snapshot, setSnapshot] = useState<InventorySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [tabState, setTabState] = useState<TabKey>("items");
  const tab: TabKey =
    currentPage === "suppliers" ? "suppliers" : currentPage === "purchases" ? "orders" : tabState;
  const [itemOpen, setItemOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [receiveItem, setReceiveItem] = useState<InventoryItem | null>(null);
  const [movementOpen, setMovementOpen] = useState(false);
  const [supplierDialog, setSupplierDialog] = useState<InventorySupplier | null>(null);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [receiveOrder, setReceiveOrder] = useState<PurchaseOrderRecord | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);

  useEffect(() => {
    let active = true;
    getInventorySnapshotAction()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setSnapshot(result.snapshot);
          setLoadError("");
        } else {
          setSnapshot(null);
          setLoadError(result.error);
        }
      })
      .catch(() => {
        if (!active) return;
        setSnapshot(null);
        setLoadError("Could not load inventory data. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const reload = () => {
    setLoading(true);
    setRefreshKey((value) => value + 1);
  };

  const items = useMemo(() => snapshot?.items ?? [], [snapshot]);
  const locations = useMemo(() => snapshot?.locations ?? [], [snapshot]);
  const suppliers = useMemo(() => snapshot?.suppliers ?? [], [snapshot]);
  const orders = useMemo(() => snapshot?.purchaseOrders ?? [], [snapshot]);
  const receipts = useMemo(() => snapshot?.receipts ?? [], [snapshot]);
  const returns = useMemo(() => snapshot?.returns ?? [], [snapshot]);
  const currency = snapshot?.currency ?? "AFN";

  const notify = (result: { ok: true } | { ok: false; error: string }, message: string) => {
    if (result.ok) {
      pushToast({ title: message, variant: "success" });
      reload();
    } else {
      pushToast({ title: result.error, variant: "danger" });
    }
  };

  if (loading && !snapshot) {
    return <ModuleSkeleton kind="inventory" />;
  }

  if (loadError || !snapshot) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm text-muted-foreground">{loadError || "Inventory data is unavailable."}</p>
        <Button className="mt-4" variant="outline" onClick={reload}>
          Try again
        </Button>
      </Card>
    );
  }

  const capabilities = snapshot.capabilities;

  const counts: Record<TabKey, number> = {
    items: items.length,
    stock: snapshot.movements.length,
    suppliers: suppliers.length,
    orders: orders.length,
    receipts: receipts.length,
    returns: returns.length,
    requests: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-medium text-brand-600 uppercase tracking-wider">
            Inventory Control
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Inventory</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Items, locations, stock movements, suppliers, purchase orders, receipts and returns
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === "items" && capabilities.canManageItems ? (
            <>
              <Button size="sm" variant="outline" className="h-9" onClick={() => setLocationOpen(true)}>
                <MapPin className="h-4 w-4 mr-1.5" /> Add Location
              </Button>
              <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" onClick={() => setItemOpen(true)}>
                <Plus className="h-4 w-4 mr-1.5" /> Add Item
              </Button>
            </>
          ) : null}
          {tab === "stock" && capabilities.canMoveStock ? (
            <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" onClick={() => setMovementOpen(true)}>
              <SlidersHorizontal className="h-4 w-4 mr-1.5" /> Record Movement
            </Button>
          ) : null}
          {tab === "suppliers" && capabilities.canManagePurchasing ? (
            <Button
              size="sm"
              className="h-9 bg-brand-600 hover:bg-brand-700"
              onClick={() => {
                setSupplierDialog(null);
                setSupplierOpen(true);
              }}
            >
              <Plus className="h-4 w-4 mr-1.5" /> Add Supplier
            </Button>
          ) : null}
          {tab === "orders" && capabilities.canManagePurchasing ? (
            <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" onClick={() => setOrderOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> New Purchase Order
            </Button>
          ) : null}
          {tab === "returns" && capabilities.canManagePurchasing ? (
            <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" onClick={() => setReturnOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> New Return
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Items" value={snapshot.stats.totalItems} icon={Boxes} accent="brand" delay={0} sub={`${snapshot.stats.stockUnits} units on hand`} />
        <KpiCard label="Stock Value" value={snapshot.stats.stockValueMinor} format={(value) => amount(value, currency)} icon={DollarSign} accent="emerald" delay={0.05} />
        <KpiCard label="Low Stock" value={snapshot.stats.lowStock} icon={AlertTriangle} accent="amber" delay={0.1} sub="at or below reorder level" />
        <KpiCard label="Open Orders" value={snapshot.stats.openPurchaseOrders} icon={ShoppingCart} accent="violet" delay={0.15} sub={`${snapshot.stats.pendingReceipts} awaiting receipt`} />
      </div>

      <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
        <div className="p-3 border-b border-border flex flex-wrap items-center gap-1">
          {TABS.map((entry) => {
            const Icon = entry.icon;
            const active = tab === entry.key;
            return (
              <button
                key={entry.key}
                onClick={() => {
                  setTabState(entry.key);
                  if (entry.key === "suppliers") setPage("suppliers");
                  else if (entry.key === "orders") setPage("purchases");
                  else if (currentPage !== "inventory") setPage("inventory");
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                  active ? "bg-brand-50 text-brand-700" : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                }`}
              >
                <Icon className="h-4 w-4" />
                {entry.label}
                <span className="text-[10px] text-muted-foreground">{counts[entry.key]}</span>
              </button>
            );
          })}
        </div>

        {tab === "items" ? (
          <ItemsTable
            items={items}
            currency={currency}
            canReceive={Boolean(capabilities.canMoveStock)}
            onReceive={(item) => setReceiveItem(item)}
          />
        ) : null}
        {tab === "stock" ? <MovementsTable movements={snapshot.movements} currency={currency} /> : null}
        {tab === "suppliers" ? (
          <SuppliersTable
            suppliers={suppliers}
            currency={currency}
            canEdit={Boolean(capabilities.canManagePurchasing)}
            onEdit={(supplier) => {
              setSupplierDialog(supplier);
              setSupplierOpen(true);
            }}
          />
        ) : null}
        {tab === "orders" ? (
          <OrdersTable
            orders={orders}
            currency={currency}
            canApprove={Boolean(capabilities.canApprovePurchasing)}
            canReceive={Boolean(capabilities.canManagePurchasing)}
            onApprove={(order) => {
              approvePurchaseOrderAction(order.id).then((result) =>
                notify(result, "Purchase order approved."),
              );
            }}
            onReceive={(order) => setReceiveOrder(order)}
          />
        ) : null}
        {tab === "receipts" ? <ReceiptsTable receipts={receipts} /> : null}
        {tab === "returns" ? (
          <ReturnsTable
            returns={returns}
            currency={currency}
            canApprove={Boolean(capabilities.canApprovePurchasing)}
            onApprove={(entry) => {
              approvePurchaseReturnAction(entry.id).then((result) =>
                notify(result, "Return approved."),
              );
            }}
            onComplete={(entry) => {
              completePurchaseReturnAction(entry.id).then((result) =>
                notify(result, "Return completed and stock updated."),
              );
            }}
          />
        ) : null}

        {tab === "requests" ? (
          <div className="p-5">
            <StockRequestsAndCountsPanel
              items={items}
              canAdjust={Boolean(capabilities.canMoveStock)}
            />
          </div>
        ) : null}
      </Card>

      {itemOpen ? <CreateItemDialog onClose={() => setItemOpen(false)} onSaved={() => { setItemOpen(false); notify({ ok: true }, "Item created."); }} /> : null}
      {locationOpen ? <CreateLocationDialog onClose={() => setLocationOpen(false)} onSaved={(saved) => { setLocationOpen(false); notify(saved, "Location saved."); }} /> : null}
      {receiveItem ? (
        <ReceiveStockDialog
          item={receiveItem}
          items={items}
          locations={locations}
          currency={currency}
          onClose={() => setReceiveItem(null)}
          onSaved={(saved) => {
            if (saved.ok) setReceiveItem(null);
            notify(saved, "Stock received.");
          }}
        />
      ) : null}
      {movementOpen ? (
        <MovementDialog
          items={items}
          locations={locations}
          currency={currency}
          onClose={() => setMovementOpen(false)}
          onSaved={(saved) => {
            if (saved.ok) setMovementOpen(false);
            notify(saved, "Stock movement recorded.");
          }}
        />
      ) : null}
      {supplierOpen ? (
        <SupplierDialog
          supplier={supplierDialog}
          onClose={() => setSupplierOpen(false)}
          onSaved={(saved) => {
            if (saved.ok) setSupplierOpen(false);
            notify(saved, supplierDialog ? "Supplier updated." : "Supplier created.");
          }}
        />
      ) : null}
      {orderOpen ? (
        <CreateOrderDialog
          items={items}
          suppliers={suppliers}
          currency={currency}
          onClose={() => setOrderOpen(false)}
          onSaved={(saved) => {
            if (saved.ok) setOrderOpen(false);
            notify(saved, "Purchase order created.");
          }}
        />
      ) : null}
      {receiveOrder ? (
        <ReceiveOrderDialog
          order={receiveOrder}
          locations={locations}
          currency={currency}
          onClose={() => setReceiveOrder(null)}
          onSaved={(saved) => {
            if (saved.ok) setReceiveOrder(null);
            notify(saved, "Goods received.");
          }}
        />
      ) : null}
      {returnOpen ? (
        <CreateReturnDialog
          orders={orders}
          items={items}
          currency={currency}
          onClose={() => setReturnOpen(false)}
          onSaved={(saved) => {
            if (saved.ok) setReturnOpen(false);
            notify(saved, "Purchase return created.");
          }}
        />
      ) : null}
    </div>
  );
}

function ItemsTable({
  items,
  currency,
  canReceive,
  onReceive,
}: {
  items: InventoryItem[];
  currency: string;
  canReceive: boolean;
  onReceive: (item: InventoryItem) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-accent/30 border-b border-border">
          <tr>
            <Th>Item</Th><Th>Category</Th><Th>Stock</Th><Th>Reorder</Th>
            <Th>Cost</Th><Th>Value</Th><Th>Batches</Th><Th>Status</Th><Th className="text-right pr-4">Action</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <motion.tr key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: index * 0.02 }} className="border-b border-border/50 hover:bg-accent/30">
              <Td>
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${item.lowStock ? "bg-rose-50 text-rose-600" : "bg-brand-50 text-brand-600"}`}>
                    <Package className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{item.name}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">{item.sku}</p>
                  </div>
                </div>
              </Td>
              <Td><Badge variant="outline" className="text-[10px]">{item.category || "Other"}</Badge></Td>
              <Td><span className={`text-sm font-semibold tabular-nums ${item.lowStock ? "text-rose-600" : ""}`}>{item.stock}</span><span className="text-xs text-muted-foreground ml-1">{item.unit}</span></Td>
              <Td><span className="text-xs text-muted-foreground tabular-nums">{item.reorderLevel}</span></Td>
              <Td><span className="text-xs tabular-nums">{amount(item.costPriceMinor, currency)}</span></Td>
              <Td><span className="text-sm font-semibold tabular-nums">{amount(item.valueMinor, currency)}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{item.batches.length}</span></Td>
              <Td>{item.lowStock ? <StatusPill status="warning">Low stock</StatusPill> : <StatusPill status="success">In stock</StatusPill>}</Td>
              <Td className="text-right pr-4">
                {canReceive ? (
                  <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onReceive(item)}>
                    <ArrowDownToLine className="h-3.5 w-3.5 mr-1" /> Receive
                  </Button>
                ) : null}
              </Td>
            </motion.tr>
          ))}
          {items.length === 0 ? <Empty colSpan={9} message="No items yet. Add the first inventory item." /> : null}
        </tbody>
      </table>
    </div>
  );
}

function MovementsTable({
  movements,
  currency,
}: {
  movements: InventorySnapshot["movements"];
  currency: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-accent/30 border-b border-border">
          <tr>
            <Th>Date</Th><Th>Item</Th><Th>Batch</Th><Th>Type</Th>
            <Th>Quantity</Th><Th>Location</Th><Th>By</Th><Th>Notes</Th>
          </tr>
        </thead>
        <tbody>
          {movements.map((movement) => (
            <tr key={movement.id} className="border-b border-border/50 hover:bg-accent/30">
              <Td><span className="text-xs text-muted-foreground">{when(movement.createdAt)}</span></Td>
              <Td><span className="text-sm font-medium">{movement.itemName}</span></Td>
              <Td><span className="text-xs font-mono">{movement.batchNo || "—"}</span></Td>
              <Td><Badge variant="outline" className="text-[10px]">{MOVEMENT_LABELS[movement.movementType] ?? movement.movementType}</Badge></Td>
              <Td><span className={`text-sm font-semibold tabular-nums ${movement.quantity < 0 ? "text-rose-600" : "text-emerald-600"}`}>{movement.quantity > 0 ? "+" : ""}{movement.quantity}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{movement.locationName || "Unassigned"}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{movement.actorName}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{movement.notes || "—"}</span></Td>
            </tr>
          ))}
          {movements.length === 0 ? <Empty colSpan={8} message="No stock movements yet." /> : null}
        </tbody>
      </table>
    </div>
  );
}

function SuppliersTable({
  suppliers,
  currency,
  canEdit,
  onEdit,
}: {
  suppliers: InventorySupplier[];
  currency: string;
  canEdit: boolean;
  onEdit: (supplier: InventorySupplier) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-accent/30 border-b border-border">
          <tr>
            <Th>Supplier</Th><Th>Contact</Th><Th>Terms</Th><Th>Balance</Th>
            <Th>Status</Th><Th className="text-right pr-4">Action</Th>
          </tr>
        </thead>
        <tbody>
          {suppliers.map((supplier) => (
            <tr key={supplier.id} className="border-b border-border/50 hover:bg-accent/30">
              <Td>
                <p className="text-sm font-medium">{supplier.name}</p>
                <p className="text-[11px] text-muted-foreground font-mono">{supplier.code}</p>
              </Td>
              <Td>
                <p className="text-xs">{supplier.contactName || "—"}</p>
                <p className="text-[11px] text-muted-foreground">{supplier.contactPhone || supplier.contactEmail || "—"}</p>
              </Td>
              <Td><span className="text-xs">{supplier.paymentTerms}</span></Td>
              <Td><span className={`text-sm font-semibold tabular-nums ${supplier.balanceMinor > 0 ? "text-rose-600" : "text-muted-foreground"}`}>{amount(supplier.balanceMinor, currency)}</span></Td>
              <Td>{supplier.isActive ? <StatusPill status="success">Active</StatusPill> : <StatusPill status="neutral">Inactive</StatusPill>}</Td>
              <Td className="text-right pr-4">
                {canEdit ? <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onEdit(supplier)}>Edit</Button> : null}
              </Td>
            </tr>
          ))}
          {suppliers.length === 0 ? <Empty colSpan={6} message="No suppliers yet. Add a supplier to order stock." /> : null}
        </tbody>
      </table>
    </div>
  );
}

function OrdersTable({
  orders,
  currency,
  canApprove,
  canReceive,
  onApprove,
  onReceive,
}: {
  orders: PurchaseOrderRecord[];
  currency: string;
  canApprove: boolean;
  canReceive: boolean;
  onApprove: (order: PurchaseOrderRecord) => void;
  onReceive: (order: PurchaseOrderRecord) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-accent/30 border-b border-border">
          <tr>
            <Th>Order</Th><Th>Supplier</Th><Th>Date</Th><Th>Total</Th>
            <Th>Received</Th><Th>Status</Th><Th className="text-right pr-4">Action</Th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const ordered = order.lines.reduce((sum, line) => sum + line.quantity, 0);
            const received = order.lines.reduce((sum, line) => sum + line.receivedQuantity, 0);
            return (
              <tr key={order.id} className="border-b border-border/50 hover:bg-accent/30">
                <Td>
                  <p className="text-sm font-medium font-mono">{order.poNo}</p>
                  <p className="text-[11px] text-muted-foreground">{order.lines.length} lines</p>
                </Td>
                <Td><span className="text-sm">{order.supplierName}</span></Td>
                <Td><span className="text-xs text-muted-foreground">{date(order.createdAt)}</span></Td>
                <Td><span className="text-sm font-semibold tabular-nums">{amount(order.totalMinor, order.currency || currency)}</span></Td>
                <Td><span className="text-xs text-muted-foreground tabular-nums">{received}/{ordered}</span></Td>
                <Td><StatusPill status={statusTone(order.status)}>{PO_LABELS[order.status] ?? order.status}</StatusPill></Td>
                <Td className="text-right pr-4">
                  <div className="flex justify-end gap-1">
                    {canApprove && ["draft", "pending_approval", "sent"].includes(order.status) ? (
                      <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onApprove(order)}>
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                      </Button>
                    ) : null}
                    {canReceive && ["approved", "partially_received"].includes(order.status) ? (
                      <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onReceive(order)}>
                        <ArrowDownToLine className="h-3.5 w-3.5 mr-1" /> Receive
                      </Button>
                    ) : null}
                  </div>
                </Td>
              </tr>
            );
          })}
          {orders.length === 0 ? <Empty colSpan={7} message="No purchase orders yet." /> : null}
        </tbody>
      </table>
    </div>
  );
}

function ReceiptsTable({ receipts }: { receipts: GoodsReceiptRecord[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-accent/30 border-b border-border">
          <tr>
            <Th>Receipt</Th><Th>Purchase Order</Th><Th>Supplier</Th>
            <Th>Received</Th><Th>Lines</Th><Th>Received By</Th><Th>Notes</Th>
          </tr>
        </thead>
        <tbody>
          {receipts.map((receipt) => (
            <tr key={receipt.id} className="border-b border-border/50 hover:bg-accent/30">
              <Td><span className="text-sm font-medium font-mono">{receipt.receiptNo}</span></Td>
              <Td><span className="text-xs font-mono">{receipt.poNo}</span></Td>
              <Td><span className="text-sm">{receipt.supplierName}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{when(receipt.receivedAt)}</span></Td>
              <Td><span className="text-xs">{receipt.lineCount}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{receipt.receivedByName}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{receipt.notes || "—"}</span></Td>
            </tr>
          ))}
          {receipts.length === 0 ? <Empty colSpan={7} message="No goods receipts yet." /> : null}
        </tbody>
      </table>
    </div>
  );
}

function ReturnsTable({
  returns,
  currency,
  canApprove,
  onApprove,
  onComplete,
}: {
  returns: PurchaseReturnRecord[];
  currency: string;
  canApprove: boolean;
  onApprove: (entry: PurchaseReturnRecord) => void;
  onComplete: (entry: PurchaseReturnRecord) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-accent/30 border-b border-border">
          <tr>
            <Th>Return</Th><Th>Purchase Order</Th><Th>Supplier</Th><Th>Reason</Th>
            <Th>Credit</Th><Th>Status</Th><Th className="text-right pr-4">Action</Th>
          </tr>
        </thead>
        <tbody>
          {returns.map((entry) => (
            <tr key={entry.id} className="border-b border-border/50 hover:bg-accent/30">
              <Td>
                <p className="text-sm font-medium font-mono">{entry.returnNo}</p>
                <p className="text-[11px] text-muted-foreground">{entry.lines.length} lines</p>
              </Td>
              <Td><span className="text-xs font-mono">{entry.poNo}</span></Td>
              <Td><span className="text-sm">{entry.supplierName}</span></Td>
              <Td><span className="text-xs text-muted-foreground">{entry.reason}</span></Td>
              <Td><span className="text-sm font-semibold tabular-nums">{amount(entry.amountMinor, entry.currency || currency)}</span></Td>
              <Td><StatusPill status={statusTone(entry.status)}>{RETURN_LABELS[entry.status] ?? entry.status}</StatusPill></Td>
              <Td className="text-right pr-4">
                <div className="flex justify-end gap-1">
                  {canApprove && entry.status === "draft" ? (
                    <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onApprove(entry)}>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                    </Button>
                  ) : null}
                  {canApprove && entry.status === "approved" ? (
                    <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onComplete(entry)}>
                      <ArrowUpFromLine className="h-3.5 w-3.5 mr-1" /> Complete
                    </Button>
                  ) : null}
                </div>
              </Td>
            </tr>
          ))}
          {returns.length === 0 ? <Empty colSpan={7} message="No purchase returns yet." /> : null}
        </tbody>
      </table>
    </div>
  );
}

function CreateItemDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("piece");
  const [reorder, setReorder] = useState("0");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setSaving(true);
    const result = await createInventoryItemAction({
      sku,
      name,
      category,
      unit,
      reorderLevel: reorder,
      description,
    });
    setSaving(false);
    if (result.ok) onSaved();
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Inventory Item</DialogTitle>
          <DialogDescription>Create a stock item with a reorder level.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Name *"><Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Surgical gloves" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU"><Input value={sku} onChange={(event) => setSku(event.target.value)} placeholder="Auto-generated" /></Field>
            <Field label="Category"><Input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Consumables" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Unit *"><Input value={unit} onChange={(event) => setUnit(event.target.value)} placeholder="box" /></Field>
            <Field label="Reorder level *"><Input type="number" min={0} value={reorder} onChange={(event) => setReorder(event.target.value)} /></Field>
          </div>
          <Field label="Description"><Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} /></Field>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving} onClick={submit}>{saving ? "Saving..." : "Create item"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateLocationDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (result: { ok: true } | { ok: false; error: string }) => void;
}) {
  const [name, setName] = useState("Main Store");
  const [type, setType] = useState("warehouse");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setSaving(true);
    const result = await createStockLocationAction({ name, type });
    setSaving(false);
    if (result.ok) onSaved(result);
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Stock Location</DialogTitle>
          <DialogDescription>Create a store or department location for stock.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Location name *"><Input value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label="Type *">
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STOCK_LOCATION_TYPE_VALUES.map((value) => (
                  <SelectItem key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving} onClick={submit}>{saving ? "Saving..." : "Add location"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReceiveStockDialog({
  item,
  items,
  locations,
  currency,
  onClose,
  onSaved,
}: {
  item: InventoryItem;
  items: InventoryItem[];
  locations: InventoryLocation[];
  currency: string;
  onClose: () => void;
  onSaved: (result: { ok: true } | { ok: false; error: string }) => void;
}) {
  const [itemId, setItemId] = useState(item.id);
  const [batchNo, setBatchNo] = useState(`B-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`);
  const [expiryDate, setExpiryDate] = useState(expiryDefault());
  const [quantity, setQuantity] = useState("1");
  const [cost, setCost] = useState(majorFromMinor(item.costPriceMinor, currency));
  const [salePrice, setSalePrice] = useState(majorFromMinor(item.salePriceMinor, currency));
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selected = items.find((entry) => entry.id === itemId) ?? item;

  const submit = async () => {
    setSaving(true);
    const result = await receiveInventoryStockAction({
      itemId,
      batchNo,
      expiryDate,
      quantity,
      costPriceMinor: moneyFromMajor(Number(cost) || 0, currency).amountMinor,
      salePriceMinor: moneyFromMajor(Number(salePrice) || 0, currency).amountMinor,
      currency,
      locationId,
      notes,
    });
    setSaving(false);
    if (result.ok) onSaved(result);
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Receive Stock</DialogTitle>
          <DialogDescription>Add a batch to a stock location.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Item *">
              <Select value={itemId} onValueChange={setItemId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {items.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Location *">
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger><SelectValue placeholder="Choose location" /></SelectTrigger>
                <SelectContent>
                  {locations.map((location) => <SelectItem key={location.id} value={location.id}>{location.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Batch number *"><Input value={batchNo} onChange={(event) => setBatchNo(event.target.value)} /></Field>
            <Field label="Expiry date *"><Input type="date" value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Quantity *"><Input type="number" min={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} /></Field>
            <Field label={`Cost per unit (${currency})`}><Input type="number" min={0} step="0.01" value={cost} onChange={(event) => setCost(event.target.value)} /></Field>
            <Field label={`Sale price (${currency})`}><Input type="number" min={0} step="0.01" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} /></Field>
          </div>
          <p className="text-xs text-muted-foreground">{selected.name} currently has {selected.stock} {selected.unit} on hand.</p>
          <Field label="Notes"><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} /></Field>
          {locations.length === 0 ? <p className="text-xs text-amber-600">Add a stock location before receiving stock.</p> : null}
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving || locations.length === 0} onClick={submit}>{saving ? "Saving..." : "Receive stock"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MovementDialog({
  items,
  locations,
  currency,
  onClose,
  onSaved,
}: {
  items: InventoryItem[];
  locations: InventoryLocation[];
  currency: string;
  onClose: () => void;
  onSaved: (result: { ok: true } | { ok: false; error: string }) => void;
}) {
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const item = items.find((entry) => entry.id === itemId) ?? items[0];
  const [batchId, setBatchId] = useState(item?.batches[0]?.id ?? "");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [movementType, setMovementType] = useState("out");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const batches = item?.batches ?? [];

  const submit = async () => {
    setSaving(true);
    const result = await recordInventoryMovementAction({
      itemId,
      batchId,
      locationId,
      movementType,
      quantity,
      notes,
    });
    setSaving(false);
    if (result.ok) onSaved(result);
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record Stock Movement</DialogTitle>
          <DialogDescription>Record stock out, damage, expiry or a signed adjustment.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Item *">
              <Select
                value={itemId}
                onValueChange={(value) => {
                  setItemId(value);
                  const next = items.find((entry) => entry.id === value);
                  setBatchId(next?.batches[0]?.id ?? "");
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {items.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Batch *">
              <Select value={batchId} onValueChange={setBatchId}>
                <SelectTrigger><SelectValue placeholder="Choose batch" /></SelectTrigger>
                <SelectContent>
                  {batches.map((batch) => (
                    <SelectItem key={batch.id} value={batch.id}>
                      {batch.batchNo} · {batch.quantity} left · exp {batch.expiryDate}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Location *">
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger><SelectValue placeholder="Choose location" /></SelectTrigger>
                <SelectContent>
                  {locations.map((location) => <SelectItem key={location.id} value={location.id}>{location.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Movement type *">
              <Select value={movementType} onValueChange={setMovementType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STOCK_MOVEMENT_VALUES.map((value) => (
                    <SelectItem key={value} value={value}>{MOVEMENT_LABELS[value]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label={movementType === "adjustment" ? "Adjustment quantity (use - for losses) *" : "Quantity *"}>
            <Input type="number" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </Field>
          <p className="text-xs text-muted-foreground">
            {item ? `${item.name} has ${item.batches.reduce((sum, batch) => sum + batch.quantity, 0)} ${item.unit} in all batches.` : ""}
          </p>
          <Field label="Reason / notes"><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} /></Field>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving || !batchId || !locationId} onClick={submit}>{saving ? "Saving..." : "Record movement"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SupplierDialog({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: InventorySupplier | null;
  onClose: () => void;
  onSaved: (result: { ok: true } | { ok: false; error: string }) => void;
}) {
  const [name, setName] = useState(supplier?.name ?? "");
  const [contactName, setContactName] = useState(supplier?.contactName ?? "");
  const [email, setEmail] = useState(supplier?.contactEmail ?? "");
  const [phone, setPhone] = useState(supplier?.contactPhone ?? "");
  const [address, setAddress] = useState(supplier?.address ?? "");
  const [paymentTerms, setPaymentTerms] = useState(supplier?.paymentTerms ?? "net30");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setSaving(true);
    const payload = {
      name,
      contactName,
      contactEmail: email,
      contactPhone: phone,
      address,
      paymentTerms,
      isActive: supplier?.isActive ?? true,
    };
    const result = supplier
      ? await updateInventorySupplierAction({ ...payload, id: supplier.id, version: supplier.version })
      : await createInventorySupplierAction(payload);
    setSaving(false);
    if (result.ok) onSaved(result);
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{supplier ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
          <DialogDescription>Supplier contacts, payment terms and account balance.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Supplier name *"><Input value={name} onChange={(event) => setName(event.target.value)} /></Field>
            <Field label="Contact name"><Input value={contactName} onChange={(event) => setContactName(event.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Email"><Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
            <Field label="Phone"><Input value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
          </div>
          <Field label="Address"><Input value={address} onChange={(event) => setAddress(event.target.value)} /></Field>
          <Field label="Payment terms">
            <Select value={paymentTerms} onValueChange={setPaymentTerms}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="net15">Net 15</SelectItem>
                <SelectItem value="net30">Net 30</SelectItem>
                <SelectItem value="net60">Net 60</SelectItem>
                <SelectItem value="cod">Cash on delivery</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving} onClick={submit}>{saving ? "Saving..." : supplier ? "Save supplier" : "Add supplier"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type OrderDraftLine = {
  key: number;
  itemId: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

function CreateOrderDialog({
  items,
  suppliers,
  currency,
  onClose,
  onSaved,
}: {
  items: InventoryItem[];
  suppliers: InventorySupplier[];
  currency: string;
  onClose: () => void;
  onSaved: (result: { ok: true } | { ok: false; error: string }) => void;
}) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<OrderDraftLine[]>([
    { key: 1, itemId: items[0]?.id ?? "", description: items[0]?.name ?? "", quantity: "1", unitPrice: "0" },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const updateLine = (key: number, patch: Partial<OrderDraftLine>) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  const submit = async () => {
    setSaving(true);
    const result = await createPurchaseOrderAction({
      supplierId,
      notes,
      lines: lines.map((line) => ({
        itemId: line.itemId || null,
        description: line.description || items.find((entry) => entry.id === line.itemId)?.name || "",
        quantity: line.quantity,
        unitPriceMinor: moneyFromMajor(Number(line.unitPrice) || 0, currency).amountMinor,
      })),
    });
    setSaving(false);
    if (result.ok) onSaved(result);
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Purchase Order</DialogTitle>
          <DialogDescription>Order stock from a supplier. Another user approves it.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Supplier *">
            <Select value={supplierId} onValueChange={setSupplierId}>
              <SelectTrigger><SelectValue placeholder="Choose supplier" /></SelectTrigger>
              <SelectContent>
                {suppliers.filter((supplier) => supplier.isActive).map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id}>{supplier.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="space-y-2">
            {lines.map((line, index) => (
              <div key={line.key} className="grid grid-cols-12 gap-2 items-end rounded-lg border border-border/60 p-3">
                <div className="col-span-5">
                  <Field label={`Item ${index + 1}`}>
                    <Select
                      value={line.itemId}
                      onValueChange={(value) => {
                        const item = items.find((entry) => entry.id === value);
                        updateLine(line.key, { itemId: value, description: item?.name ?? line.description });
                      }}
                    >
                      <SelectTrigger><SelectValue placeholder="Choose item" /></SelectTrigger>
                      <SelectContent>
                        {items.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <div className="col-span-3">
                  <Field label="Description">
                    <Input value={line.description} onChange={(event) => updateLine(line.key, { description: event.target.value })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Quantity">
                    <Input type="number" min={1} value={line.quantity} onChange={(event) => updateLine(line.key, { quantity: event.target.value })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label={`Unit cost (${currency})`}>
                    <Input type="number" min={0} step="0.01" value={line.unitPrice} onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })} />
                  </Field>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setLines((current) => [
                  ...current,
                  { key: Date.now(), itemId: items[0]?.id ?? "", description: items[0]?.name ?? "", quantity: "1", unitPrice: "0" },
                ])
              }
            >
              <Plus className="h-4 w-4 mr-1.5" /> Add line
            </Button>
            {lines.length > 1 ? (
              <Button variant="ghost" size="sm" onClick={() => setLines((current) => current.filter((line) => line.key !== current[current.length - 1]?.key))}>Remove last line</Button>
            ) : null}
          </div>
          <Field label="Notes"><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} /></Field>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving || !supplierId || lines.length === 0} onClick={submit}>{saving ? "Saving..." : "Create purchase order"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReceiveOrderDialog({
  order,
  locations,
  currency,
  onClose,
  onSaved,
}: {
  order: PurchaseOrderRecord;
  locations: InventoryLocation[];
  currency: string;
  onClose: () => void;
  onSaved: (result: { ok: true } | { ok: false; error: string }) => void;
}) {
  const openLines = order.lines.filter((line) => line.receivedQuantity < line.quantity);
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [drafts, setDrafts] = useState<Record<string, { quantity: string; batchNo: string; expiryDate: string; unitCost: string }>>(
    Object.fromEntries(
      openLines.map((line) => [
        line.id,
        {
          quantity: String(line.quantity - line.receivedQuantity),
          batchNo: `B-${order.poNo}`,
          expiryDate: expiryDefault(),
          unitCost: majorFromMinor(line.unitPriceMinor, currency),
        },
      ]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const update = (lineId: string, patch: Partial<{ quantity: string; batchNo: string; expiryDate: string; unitCost: string }>) => {
    setDrafts((current) => {
      const existing = current[lineId];
      if (!existing) return current;
      return { ...current, [lineId]: { ...existing, ...patch } };
    });
  };

  const submit = async () => {
    setSaving(true);
    const lines = openLines
      .filter((line) => Number(drafts[line.id]?.quantity ?? 0) > 0)
      .map((line) => ({
        poLineId: line.id,
        quantity: drafts[line.id]?.quantity ?? "0",
        batchNo: drafts[line.id]?.batchNo ?? "",
        expiryDate: drafts[line.id]?.expiryDate ?? "",
        unitCostMinor: moneyFromMajor(Number(drafts[line.id]?.unitCost) || 0, currency).amountMinor,
      }));
    const result = await receivePurchaseOrderAction({
      purchaseOrderId: order.id,
      locationId: locationId || null,
      notes,
      lines,
    });
    setSaving(false);
    if (result.ok) onSaved(result);
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Receive {order.poNo}</DialogTitle>
          <DialogDescription>Record quantities and batches received from {order.supplierName}.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Stock location">
            <Select value={locationId} onValueChange={setLocationId}>
              <SelectTrigger><SelectValue placeholder="Choose location" /></SelectTrigger>
              <SelectContent>
                {locations.map((location) => <SelectItem key={location.id} value={location.id}>{location.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          {openLines.map((line) => {
            const draft = drafts[line.id];
            return (
              <div key={line.id} className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">{line.description}</p>
                  <span className="text-xs text-muted-foreground">Remaining {line.quantity - line.receivedQuantity}</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <Field label="Quantity"><Input type="number" min={0} value={draft?.quantity ?? ""} onChange={(event) => update(line.id, { quantity: event.target.value })} /></Field>
                  <Field label="Batch"><Input value={draft?.batchNo ?? ""} onChange={(event) => update(line.id, { batchNo: event.target.value })} /></Field>
                  <Field label="Expiry"><Input type="date" value={draft?.expiryDate ?? ""} onChange={(event) => update(line.id, { expiryDate: event.target.value })} /></Field>
                  <Field label={`Unit cost (${currency})`}><Input type="number" min={0} step="0.01" value={draft?.unitCost ?? ""} onChange={(event) => update(line.id, { unitCost: event.target.value })} /></Field>
                </div>
              </div>
            );
          })}
          <Field label="Notes"><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} /></Field>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving || openLines.length === 0} onClick={submit}>{saving ? "Saving..." : "Receive goods"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateReturnDialog({
  orders,
  items,
  currency,
  onClose,
  onSaved,
}: {
  orders: PurchaseOrderRecord[];
  items: InventoryItem[];
  currency: string;
  onClose: () => void;
  onSaved: (result: { ok: true } | { ok: false; error: string }) => void;
}) {
  const returnable = orders.filter((order) =>
    order.lines.some((line) => line.itemId && line.receivedQuantity > 0),
  );
  const [orderId, setOrderId] = useState(returnable[0]?.id ?? "");
  const order = returnable.find((entry) => entry.id === orderId) ?? returnable[0];
  const [reason, setReason] = useState("Damaged on arrival");
  const [drafts, setDrafts] = useState<Record<string, { batchId: string; quantity: string }>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const lines = order?.lines.filter((line) => line.itemId && line.receivedQuantity > 0) ?? [];

  const batchesFor = (itemId: string | null) =>
    items.find((item) => item.id === itemId)?.batches.filter((batch) => batch.quantity > 0) ?? [];

  const submit = async () => {
    if (!order) return;
    setSaving(true);
    const returnLines = lines
      .map((line) => ({
        poLineId: line.id,
        itemId: line.itemId ?? "",
        batchId: drafts[line.id]?.batchId ?? batchesFor(line.itemId)[0]?.id ?? "",
        quantity: drafts[line.id]?.quantity ?? "0",
        unitCostMinor: line.unitPriceMinor,
      }))
      .filter((line) => Number(line.quantity) > 0 && line.batchId && line.itemId);
    const result = await createPurchaseReturnAction({
      purchaseOrderId: order.id,
      goodsReceiptId: null,
      reason,
      lines: returnLines,
    });
    setSaving(false);
    if (result.ok) onSaved(result);
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Purchase Return</DialogTitle>
          <DialogDescription>Return received stock to the supplier and record a credit.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Purchase order *">
            <Select value={orderId} onValueChange={(value) => { setOrderId(value); setDrafts({}); }}>
              <SelectTrigger><SelectValue placeholder="Choose order" /></SelectTrigger>
              <SelectContent>
                {returnable.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.poNo} · {entry.supplierName}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Reason *"><Input value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
          {lines.length === 0 ? <p className="text-xs text-muted-foreground">No received lines are available to return.</p> : null}
          {lines.map((line) => {
            const batches = batchesFor(line.itemId);
            const item = items.find((entry) => entry.id === line.itemId);
            const draft = drafts[line.id] ?? { batchId: batches[0]?.id ?? "", quantity: "0" };
            return (
              <div key={line.id} className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">{line.description}</p>
                  <span className="text-xs text-muted-foreground">Received {line.receivedQuantity} {item?.unit ?? ""}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Batch">
                    <Select
                      value={draft.batchId}
                      onValueChange={(value) => setDrafts((current) => ({ ...current, [line.id]: { ...draft, batchId: value } }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Choose batch" /></SelectTrigger>
                      <SelectContent>
                        {batches.map((batch) => (
                          <SelectItem key={batch.id} value={batch.id}>{batch.batchNo} · {batch.quantity} left</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Quantity">
                    <Input type="number" min={0} value={draft.quantity} onChange={(event) => setDrafts((current) => ({ ...current, [line.id]: { ...draft, quantity: event.target.value } }))} />
                  </Field>
                  <Field label={`Unit cost (${currency})`}>
                    <Input value={majorFromMinor(line.unitPriceMinor, currency)} readOnly />
                  </Field>
                </div>
              </div>
            );
          })}
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving || !order || lines.length === 0} onClick={submit}>{saving ? "Saving..." : "Create return"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={`text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-4 py-3 ${className}`}>
      {children}
    </th>
  );
}

function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3 ${className}`}>{children}</td>;
}

function Empty({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="text-center py-12 text-sm text-muted-foreground">
        {message}
      </td>
    </tr>
  );
}
