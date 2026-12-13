"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Banknote,
  Boxes,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  FileText,
  Package,
  Plus,
  Search,
  Shield,
  ShoppingCart,
  Truck,
} from "lucide-react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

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
import { ColorAvatar, KpiCard, StatusPill } from "@/components/shared/ui-bits";
import {
  createPharmacyItemAction,
  createPharmacySaleAction,
  dispensePrescriptionItemAction,
  getPharmacySnapshotAction,
  listPharmacyPatientsAction,
  preparePrescriptionAction,
  receivePharmacyStockAction,
  searchPharmacyCustomersAction,
} from "@/features/pharmacy/workflow-actions";
import type {
  PharmacyItem,
  PharmacyPatient,
  PharmacyPrescription,
  PharmacyPrescriptionItem,
  PharmacySale,
  PharmacySnapshot,
  PharmacySupplier,
} from "@/features/pharmacy/pharmacy-types";
import { PAYMENT_METHOD_VALUES } from "@/features/pharmacy/schema";
import { formatMoney, minorUnitsPerMajor } from "@/lib/money";
import { useAppStore } from "@/store/app-store";

const TABS = [
  { key: "inventory", label: "Inventory", icon: Boxes },
  { key: "prescriptions", label: "Prescriptions", icon: FileText },
  { key: "sales", label: "Point of Sale", icon: ShoppingCart },
  { key: "suppliers", label: "Suppliers", icon: Truck },
] as const;

type TabKey = (typeof TABS)[number]["key"];

type DispenseTarget = {
  prescription: PharmacyPrescription;
  item: PharmacyPrescriptionItem;
};

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  card: "Card",
  insurance: "Insurance",
  other: "Other",
};

function money(amountMinor: number, currency: string): string {
  return formatMoney({ amountMinor, currency });
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatWhen(value: string): string {
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function paymentIcon(method: string | null) {
  if (method === null) return Clock;
  if (method === "cash") return Banknote;
  if (method === "card") return CreditCard;
  return Shield;
}

function salePaymentLabel(paymentMethod: string | null): string {
  if (paymentMethod === null) return "Awaiting cashier";
  return PAYMENT_LABELS[paymentMethod] ?? paymentMethod;
}

export default function Pharmacy() {
  const { pushToast, setPage } = useAppStore();
  const [snapshot, setSnapshot] = useState<PharmacySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>("inventory");
  const [newItemOpen, setNewItemOpen] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<{ itemId: string | null } | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [dispenseTarget, setDispenseTarget] = useState<DispenseTarget | null>(null);

  useEffect(() => {
    let active = true;

    getPharmacySnapshotAction()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setSnapshot({
            items: result.items,
            prescriptions: result.prescriptions,
            sales: result.sales,
            suppliers: result.suppliers,
            stats: result.stats,
            currency: result.currency,
            canCreateItem: result.canCreateItem,
            canReceiveStock: result.canReceiveStock,
            canDispense: result.canDispense,
            canSell: result.canSell,
            canReadSuppliers: result.canReadSuppliers,
            canReleaseUnpaid: result.canReleaseUnpaid,
          });
          setLoadError("");
        } else {
          setSnapshot(null);
          setLoadError(result.error);
        }
      })
      .catch(() => {
        if (!active) return;
        setSnapshot(null);
        setLoadError("Could not load pharmacy data. Try again.");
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
  const prescriptions = useMemo(() => snapshot?.prescriptions ?? [], [snapshot]);
  const sales = useMemo(() => snapshot?.sales ?? [], [snapshot]);
  const suppliers = useMemo(() => snapshot?.suppliers ?? [], [snapshot]);
  const currency = snapshot?.currency ?? "AFN";

  const trend = useMemo(() => {
    const days: { day: string; sales: number; transactions: number }[] = [];
    const today = new Date();

    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - offset);
      const key = date.toISOString().slice(0, 10);
      const daySales = sales.filter((sale) => sale.createdAt.slice(0, 10) === key);
      days.push({
        day: date.toLocaleDateString("en-GB", { weekday: "short" }),
        sales: daySales.reduce((sum, sale) => sum + sale.totalMinor, 0),
        transactions: daySales.length,
      });
    }

    return days;
  }, [sales]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
              Pharmacy Management
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Pharmacy</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Medicines, prescriptions, dispensing and counter sales
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" className="h-9" onClick={() => setPage("purchases")}>
            <Package className="h-4 w-4 mr-1.5" />
            Purchases
          </Button>
          {snapshot?.canReceiveStock && (
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setReceiveTarget({ itemId: null })}
            >
              <Truck className="h-4 w-4 mr-1.5" />
              Receive Stock
            </Button>
          )}
          {snapshot?.canSell && (
            <Button
              size="sm"
              className="h-9 bg-brand-600 hover:bg-brand-700 shadow-blue-glow"
              onClick={() => setSaleOpen(true)}
            >
              <ShoppingCart className="h-4 w-4 mr-1.5" />
              New Sale
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Stock Units"
          value={snapshot?.stats.totalUnits ?? 0}
          icon={Package}
          accent="brand"
          sub={`${items.length} catalog items`}
          delay={0}
        />
        <KpiCard
          label="Stock Value"
          value={snapshot?.stats.inventoryValueMinor ?? 0}
          format={(value) => money(value, currency)}
          icon={DollarSign}
          accent="emerald"
          sub="at batch cost"
          delay={0.05}
        />
        <KpiCard
          label="Low Stock"
          value={snapshot?.stats.lowStock ?? 0}
          icon={AlertTriangle}
          accent="rose"
          sub="at or below reorder level"
          delay={0.1}
        />
        <KpiCard
          label="Pending Rx"
          value={snapshot?.stats.pendingPrescriptions ?? 0}
          icon={FileText}
          accent="amber"
          sub="awaiting dispense"
          delay={0.15}
        />
      </div>

      <Card className="border-border/60 shadow-soft rounded-xl p-5">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-semibold text-foreground">Pharmacy Sales — This Week</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Daily revenue and transaction count from real sales
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-brand-600" />
              <span className="text-xs text-muted-foreground">Sales</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              <span className="text-xs text-muted-foreground">Transactions</span>
            </div>
          </div>
        </div>
        <div className="h-[240px] -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="pharmacySalesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="pharmacyTxGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.62 0.150 155)" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="oklch(0.62 0.150 155)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="oklch(0.92 0.008 255)"
                vertical={false}
              />
              <XAxis
                dataKey="day"
                stroke="oklch(0.55 0.02 260)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="oklch(0.55 0.02 260)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "white",
                  border: "1px solid oklch(0.92 0.008 255)",
                  borderRadius: "0.75rem",
                  boxShadow: "0 8px 24px -4px oklch(0.30 0.04 260 / 0.12)",
                  fontSize: "12px",
                }}
                formatter={(value: number, name: string) => [
                  name === "sales" ? money(value, currency) : value,
                  name === "sales" ? "Sales" : "Transactions",
                ]}
              />
              <Area
                type="monotone"
                dataKey="sales"
                stroke="oklch(0.535 0.195 245)"
                strokeWidth={2.5}
                fill="url(#pharmacySalesGrad)"
              />
              <Area
                type="monotone"
                dataKey="transactions"
                stroke="oklch(0.62 0.150 155)"
                strokeWidth={2}
                fill="url(#pharmacyTxGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
        <div className="border-b border-border p-2 flex items-center gap-1 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === tab.key
                  ? "bg-brand-50 text-brand-700 border border-brand-200"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
              {tab.key === "prescriptions" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-semibold">
                  {snapshot?.stats.pendingPrescriptions ?? 0}
                </span>
              )}
              {tab.key === "inventory" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                  {snapshot?.stats.lowStock ?? 0}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-5">
          {loading ? (
            <ModuleSkeleton kind="pharmacy" contentOnly />
          ) : loadError ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-foreground">{loadError}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
                Retry
              </Button>
            </div>
          ) : activeTab === "inventory" ? (
            <InventoryTab
              items={items}
              currency={currency}
              canCreateItem={snapshot?.canCreateItem ?? false}
              canReceiveStock={snapshot?.canReceiveStock ?? false}
              onCreateItem={() => setNewItemOpen(true)}
              onReceive={(itemId) => setReceiveTarget({ itemId })}
            />
          ) : activeTab === "prescriptions" ? (
            <PrescriptionsTab
              prescriptions={prescriptions}
              items={items}
              canDispense={snapshot?.canDispense ?? false}
              onDispense={(target) => setDispenseTarget(target)}
              onChanged={reload}
            />
          ) : activeTab === "sales" ? (
            <SalesTab
              sales={sales}
              currency={currency}
              canSell={snapshot?.canSell ?? false}
              onNewSale={() => setSaleOpen(true)}
            />
          ) : (
            <SuppliersTab
              suppliers={suppliers}
              canReadSuppliers={snapshot?.canReadSuppliers ?? false}
              onOpenPurchases={() => setPage("purchases")}
            />
          )}
        </div>
      </Card>

      {newItemOpen && (
        <NewItemDialog
          onClose={() => setNewItemOpen(false)}
          onSaved={() => {
            setNewItemOpen(false);
            reload();
          }}
        />
      )}

      {receiveTarget && (
        <ReceiveStockDialog
          key={receiveTarget.itemId ?? "new"}
          items={items}
          currency={currency}
          initialItemId={receiveTarget.itemId}
          onClose={() => setReceiveTarget(null)}
          onSaved={() => {
            setReceiveTarget(null);
            reload();
          }}
        />
      )}

      {saleOpen && (
        <NewSaleDialog
          key={`sale-${items.length}`}
          items={items}
          currency={currency}
          onClose={() => setSaleOpen(false)}
          onSaved={() => {
            setSaleOpen(false);
            reload();
          }}
        />
      )}

      {dispenseTarget && (
        <DispenseDialog
          key={dispenseTarget.item.id}
          target={dispenseTarget}
          items={items}
          canReleaseUnpaid={snapshot?.canReleaseUnpaid ?? false}
          onClose={() => setDispenseTarget(null)}
          onSaved={() => {
            setDispenseTarget(null);
            reload();
            pushToast({ title: "Medication dispensed", variant: "success" });
          }}
        />
      )}
    </div>
  );
}

function InventoryTab({
  items,
  currency,
  canCreateItem,
  canReceiveStock,
  onCreateItem,
  onReceive,
}: {
  items: PharmacyItem[];
  currency: string;
  canCreateItem: boolean;
  canReceiveStock: boolean;
  onCreateItem: () => void;
  onReceive: (itemId: string | null) => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const categories = useMemo(
    () => ["All", ...new Set(items.map((item) => item.category).filter(Boolean))],
    [items],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSearch =
        !query ||
        [item.name, item.genericName, item.sku, item.strength]
          .join(" ")
          .toLowerCase()
          .includes(query);
      const matchesCategory = category === "All" || item.category === category;
      return matchesSearch && matchesCategory;
    });
  }, [items, search, category]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search medicines, SKU or strength..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9 h-9"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-lg overflow-x-auto">
          {categories.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setCategory(value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                category === value
                  ? "bg-card text-foreground shadow-soft"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {value || "Uncategorised"}
            </button>
          ))}
        </div>
        {canCreateItem && (
          <Button variant="outline" size="sm" className="h-9" onClick={onCreateItem}>
            <Plus className="h-4 w-4 mr-1.5" />
            Add Medicine
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center">
          <Boxes className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm text-muted-foreground">
            {items.length === 0
              ? "No medicines in the catalog yet."
              : "No medicines match this filter."}
          </p>
          {items.length === 0 && canCreateItem && (
            <Button variant="outline" size="sm" className="mt-3" onClick={onCreateItem}>
              Add the first medicine
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((item, index) => {
            const isLow = item.stock <= item.reorderLevel;
            const stockPct = Math.min(
              100,
              (item.stock / Math.max(item.reorderLevel * 4, item.stock, 1)) * 100,
            );
            const expiringSoon = item.expiringSoon;

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.04 }}
                whileHover={{ y: -2 }}
              >
                <Card className="border-border/60 shadow-soft hover:shadow-premium transition-all rounded-xl p-4 h-full">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                          isLow ? "bg-rose-50 text-rose-600" : "bg-brand-50 text-brand-600"
                        }`}
                      >
                        <Package className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground leading-tight truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                          {[item.genericName, item.strength, item.dosageForm]
                            .filter(Boolean)
                            .join(" · ") || item.sku}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {item.category || "General"}
                      </Badge>
                      {item.isControlled && (
                        <Badge className="text-[10px] bg-rose-100 text-rose-700">
                          Controlled
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Stock</span>
                      <span
                        className={`font-semibold tabular-nums ${
                          isLow ? "text-rose-600" : "text-foreground"
                        }`}
                      >
                        {item.stock.toLocaleString()} {item.unit}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Price</span>
                      <span className="font-semibold tabular-nums">
                        {money(item.salePriceMinor, item.currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Expiry</span>
                      <span
                        className={`flex items-center gap-1 ${
                          expiringSoon ? "text-amber-600" : "text-foreground"
                        }`}
                      >
                        {expiringSoon && <Calendar className="h-3 w-3" />}
                        {item.nearestExpiry ? formatDate(item.nearestExpiry) : "No batch"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">SKU</span>
                      <span className="font-mono text-[10px]">{item.sku}</span>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Stock level
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        reorder {item.reorderLevel}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${stockPct}%` }}
                        transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                        className={`h-full rounded-full ${
                          isLow ? "bg-rose-500" : stockPct > 60 ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    {canReceiveStock && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] flex-1"
                        onClick={() => onReceive(item.id)}
                      >
                        <Truck className="h-3 w-3 mr-1" /> Receive
                      </Button>
                    )}
                    {isLow && (
                      <div className="flex items-center gap-1.5 text-[11px] text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        <span>Reorder</span>
                      </div>
                    )}
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PrescriptionsTab({
  prescriptions,
  items,
  canDispense,
  onDispense,
  onChanged,
}: {
  prescriptions: PharmacyPrescription[];
  items: PharmacyItem[];
  canDispense: boolean;
  onDispense: (target: DispenseTarget) => void;
  onChanged: () => void;
}) {
  const { pushToast } = useAppStore();
  const [preparingId, setPreparingId] = useState<string | null>(null);

  const statusInfo: Record<
    string,
    { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }
  > = {
    active: { label: "Pending", tone: "warning" },
    completed: { label: "Dispensed", tone: "success" },
    cancelled: { label: "Cancelled", tone: "danger" },
    discontinued: { label: "Discontinued", tone: "neutral" },
  };

  const paymentInfo: Record<
    string,
    { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }
  > = {
    paid: { label: "Paid", tone: "success" },
    partly_paid: { label: "Partly paid", tone: "warning" },
    unpaid: { label: "Unpaid", tone: "danger" },
  };

  const catalog = useMemo(() => items, [items]);

  const findCatalogItem = (item: PharmacyPrescriptionItem): PharmacyItem | undefined => {
    if (item.itemId) {
      const exact = catalog.find((entry) => entry.id === item.itemId);
      if (exact) return exact;
    }
    if (item.medicineId) {
      const sameMedicine = catalog.find(
        (entry) => entry.medicineId === item.medicineId && entry.isActive,
      );
      if (sameMedicine) return sameMedicine;
    }
    return catalog.find(
      (entry) => entry.name.toLowerCase() === item.medicationName.toLowerCase(),
    );
  };

  const handlePrepare = async (prescription: PharmacyPrescription) => {
    if (preparingId) return;
    setPreparingId(prescription.id);
    const result = await preparePrescriptionAction({ prescriptionId: prescription.id });
    setPreparingId(null);
    if (!result.ok) {
      pushToast({ title: "Could not prepare the bill", description: result.error, variant: "danger" });
      return;
    }
    pushToast({
      title: "Bill prepared",
      description: "Send the patient to the cashier to pay, then dispense.",
      variant: "success",
    });
    onChanged();
  };

  if (prescriptions.length === 0) {
    return (
      <div className="py-14 text-center">
        <FileText className="h-10 w-10 mx-auto mb-3 opacity-30" />
        <p className="text-sm text-muted-foreground">No prescriptions issued yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Prescriptions appear here automatically after a doctor issues them.
      </p>
      {prescriptions.map((rx, index) => {
        const info = statusInfo[rx.status] ?? { label: rx.status, tone: "neutral" as const };
        const pay = paymentInfo[rx.paymentStatus] ?? {
          label: "Unpaid",
          tone: "danger" as const,
        };
        const allDispensed =
          rx.items.length > 0 &&
          rx.items.every((item) => item.dispensedQuantity >= item.quantity);

        return (
          <motion.div
            key={rx.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: index * 0.04 }}
            className="p-4 rounded-xl border border-border/60 bg-card hover:shadow-soft transition-all"
          >
            <div className="flex items-start gap-3">
              <ColorAvatar name={rx.patientName} color="brand" />
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <p className="font-mono text-xs text-brand-600 font-semibold">
                      RX-{rx.id.slice(0, 8).toUpperCase()}
                    </p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">
                      {rx.patientName}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {rx.patientMrn} · {rx.providerName} · {formatDate(rx.prescribedAt)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <StatusPill status={pay.tone}>{pay.label}</StatusPill>
                      <StatusPill status={info.tone}>{info.label}</StatusPill>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {rx.items.filter((item) => item.dispensedQuantity >= item.quantity).length}/
                      {rx.items.length} lines done
                    </span>
                    {canDispense && rx.status === "active" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        disabled={preparingId === rx.id}
                        onClick={() => void handlePrepare(rx)}
                      >
                        {preparingId === rx.id
                          ? "Preparing..."
                          : rx.prepared
                            ? "Refresh bill"
                            : "Prepare bill"}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 mt-3">
                  {rx.items.map((item) => {
                    const remaining = Math.max(item.quantity - item.dispensedQuantity, 0);
                    const linked = Boolean(findCatalogItem(item));

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-lg bg-accent/30 border border-border/50"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Package className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{item.medicationName}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {[item.dosage, item.frequency, item.duration]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="outline" className="text-[10px] tabular-nums">
                            {item.dispensedQuantity}/{item.quantity}
                          </Badge>
                          {remaining === 0 ? (
                            <StatusPill status="success">Done</StatusPill>
                          ) : canDispense && rx.status === "active" ? (
                            <Button
                              size="sm"
                              className="h-7 text-[11px] bg-brand-600 hover:bg-brand-700"
                              disabled={!linked}
                              title={
                                linked
                                  ? "Dispense this medicine"
                                  : "Map this medicine to the catalog first"
                              }
                              onClick={() => onDispense({ prescription: rx, item })}
                            >
                              Dispense
                            </Button>
                          ) : (
                            <Badge variant="outline" className="text-[10px]">
                              {remaining} left
                            </Badge>
                          )}
                          {!linked && remaining > 0 && (
                            <AlertTriangle
                              className="h-3.5 w-3.5 text-amber-600"
                              aria-label="No matching catalog item"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {allDispensed && (
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" /> Fully dispensed
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

function SalesTab({
  sales,
  currency,
  canSell,
  onNewSale,
}: {
  sales: PharmacySale[];
  currency: string;
  canSell: boolean;
  onNewSale: () => void;
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todaySales = sales.filter(
    (sale) => new Date(sale.createdAt).getTime() >= today.getTime(),
  );
  const todayTotal = todaySales.reduce((sum, sale) => sum + sale.totalMinor, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 flex-1">
          <MiniStat
            label="Today's Sales"
            value={money(todayTotal, currency)}
            icon={DollarSign}
            accent="text-emerald-600 bg-emerald-50"
          />
          <MiniStat
            label="Transactions"
            value={todaySales.length}
            icon={ShoppingCart}
            accent="text-brand-600 bg-brand-50"
          />
          <MiniStat
            label="Total Sales"
            value={sales.length}
            icon={CheckCircle2}
            accent="text-violet-600 bg-violet-50"
          />
        </div>
        {canSell && (
          <Button
            size="sm"
            className="h-9 bg-brand-600 hover:bg-brand-700"
            onClick={onNewSale}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Sale
          </Button>
        )}
      </div>

      {sales.length === 0 ? (
        <div className="py-14 text-center">
          <ShoppingCart className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm text-muted-foreground">No pharmacy sales recorded yet.</p>
        </div>
      ) : (
        <div className="overflow-x-auto -mx-2">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <Th>Receipt</Th>
                <Th>Customer</Th>
                <Th>Items</Th>
                <Th>Payment</Th>
                <Th>Time</Th>
                <Th>Total</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {sales.map((sale, index) => {
                const PayIcon = paymentIcon(sale.paymentMethod);
                return (
                  <motion.tr
                    key={sale.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: index * 0.03 }}
                    className="border-b border-border/50 hover:bg-accent/30 transition-colors"
                  >
                    <Td>
                      <span className="text-xs font-mono text-brand-600 font-semibold">
                        {sale.receiptNo}
                      </span>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <ColorAvatar name={sale.customerName} color="brand" size="sm" />
                        <span className="text-sm font-medium">{sale.customerName}</span>
                      </div>
                    </Td>
                    <Td>
                      <span className="text-sm tabular-nums">{sale.itemCount}</span>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <PayIcon className="h-3.5 w-3.5" />
                        {salePaymentLabel(sale.paymentMethod)}
                      </div>
                    </Td>
                    <Td>
                      <span className="text-xs tabular-nums">{formatWhen(sale.createdAt)}</span>
                    </Td>
                    <Td>
                      <span className="text-sm font-semibold tabular-nums">
                        {money(sale.totalMinor, sale.currency)}
                      </span>
                    </Td>
                    <Td>
                      {sale.invoiceStatus === "paid" ? (
                        <StatusPill status="success">Paid</StatusPill>
                      ) : sale.invoiceId ? (
                        <StatusPill status="warning">Awaiting cashier</StatusPill>
                      ) : (
                        <StatusPill status="success">Completed</StatusPill>
                      )}
                    </Td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SuppliersTab({
  suppliers,
  canReadSuppliers,
  onOpenPurchases,
}: {
  suppliers: PharmacySupplier[];
  canReadSuppliers: boolean;
  onOpenPurchases: () => void;
}) {
  if (!canReadSuppliers) {
    return (
      <div className="py-14 text-center">
        <Shield className="h-10 w-10 mx-auto mb-3 opacity-30" />
        <p className="text-sm text-muted-foreground">
          Supplier records require purchasing permission.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Active suppliers used by purchasing and stock receiving
        </p>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onOpenPurchases}>
          <Truck className="h-3.5 w-3.5 mr-1" />
          Purchasing
        </Button>
      </div>

      {suppliers.length === 0 ? (
        <div className="py-14 text-center">
          <Truck className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm text-muted-foreground">No suppliers have been added yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {suppliers.map((supplier, index) => (
            <motion.div
              key={supplier.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.04 }}
            >
              <Card className="border-border/60 shadow-soft rounded-xl p-4 h-full">
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                    <Truck className="h-5 w-5" />
                  </div>
                  <StatusPill status={supplier.isActive ? "success" : "warning"}>
                    {supplier.isActive ? "Active" : "Inactive"}
                  </StatusPill>
                </div>
                <p className="text-sm font-semibold text-foreground">{supplier.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5 font-mono">{supplier.code}</p>
                <div className="space-y-1.5 mt-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Contact</span>
                    <span className="font-medium truncate">{supplier.contactName || "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Phone</span>
                    <span className="font-medium truncate">{supplier.contactPhone || "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Email</span>
                    <span className="font-medium truncate">{supplier.contactEmail || "—"}</span>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

function NewItemDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const { pushToast } = useAppStore();
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [genericName, setGenericName] = useState("");
  const [strength, setStrength] = useState("");
  const [dosageForm, setDosageForm] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("tablet");
  const [reorderLevel, setReorderLevel] = useState("10");
  const [requiresPrescription, setRequiresPrescription] = useState(true);
  const [isControlled, setIsControlled] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (pending) return;
    setPending(true);
    setError("");

    const result = await createPharmacyItemAction({
      sku,
      name,
      genericName,
      strength,
      dosageForm,
      category,
      unit,
      reorderLevel,
      requiresPrescription,
      isControlled,
    });

    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({ title: "Medicine added to catalog", variant: "success" });
    onSaved();
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add Medicine</DialogTitle>
          <DialogDescription>
            Add a medicine to the catalog before receiving stock or dispensing it.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="pharmacy-sku" className="text-xs text-muted-foreground">
              SKU
            </Label>
            <Input
              id="pharmacy-sku"
              value={sku}
              onChange={(event) => setSku(event.target.value)}
              className="mt-1 h-9"
              maxLength={50}
            />
          </div>
          <div>
            <Label htmlFor="pharmacy-name" className="text-xs text-muted-foreground">
              Medicine name
            </Label>
            <Input
              id="pharmacy-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 h-9"
              maxLength={200}
            />
          </div>
          <div>
            <Label htmlFor="pharmacy-generic" className="text-xs text-muted-foreground">
              Generic name
            </Label>
            <Input
              id="pharmacy-generic"
              value={genericName}
              onChange={(event) => setGenericName(event.target.value)}
              className="mt-1 h-9"
              maxLength={200}
            />
          </div>
          <div>
            <Label htmlFor="pharmacy-strength" className="text-xs text-muted-foreground">
              Strength
            </Label>
            <Input
              id="pharmacy-strength"
              value={strength}
              onChange={(event) => setStrength(event.target.value)}
              placeholder="e.g. 500 mg"
              className="mt-1 h-9"
              maxLength={80}
            />
          </div>
          <div>
            <Label htmlFor="pharmacy-form" className="text-xs text-muted-foreground">
              Dosage form
            </Label>
            <Input
              id="pharmacy-form"
              value={dosageForm}
              onChange={(event) => setDosageForm(event.target.value)}
              placeholder="e.g. Tablet"
              className="mt-1 h-9"
              maxLength={80}
            />
          </div>
          <div>
            <Label htmlFor="pharmacy-category" className="text-xs text-muted-foreground">
              Category
            </Label>
            <Input
              id="pharmacy-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="e.g. Analgesic"
              className="mt-1 h-9"
              maxLength={100}
            />
          </div>
          <div>
            <Label htmlFor="pharmacy-unit" className="text-xs text-muted-foreground">
              Unit
            </Label>
            <Input
              id="pharmacy-unit"
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              className="mt-1 h-9"
              maxLength={20}
            />
          </div>
          <div>
            <Label htmlFor="pharmacy-reorder" className="text-xs text-muted-foreground">
              Reorder level
            </Label>
            <Input
              id="pharmacy-reorder"
              type="number"
              min={0}
              value={reorderLevel}
              onChange={(event) => setReorderLevel(event.target.value)}
              className="mt-1 h-9"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={requiresPrescription}
              onChange={(event) => setRequiresPrescription(event.target.checked)}
            />
            Requires prescription
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={isControlled}
              onChange={(event) => setIsControlled(event.target.checked)}
            />
            Controlled medicine
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            onClick={() => void submit()}
            disabled={pending || !sku.trim() || !name.trim() || !unit.trim()}
          >
            {pending ? "Saving..." : "Add Medicine"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReceiveStockDialog({
  items,
  currency,
  initialItemId,
  onClose,
  onSaved,
}: {
  items: PharmacyItem[];
  currency: string;
  initialItemId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { pushToast } = useAppStore();
  const initialItem = items.find((item) => item.id === initialItemId) ?? null;
  const scale = minorUnitsPerMajor(currency);
  const [itemId, setItemId] = useState(initialItem?.id ?? "");
  const [batchNo, setBatchNo] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [quantity, setQuantity] = useState("");
  const [costPrice, setCostPrice] = useState(
    initialItem ? String(initialItem.costPriceMinor / scale) : "",
  );
  const [salePrice, setSalePrice] = useState(
    initialItem ? String(initialItem.salePriceMinor / scale) : "",
  );
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const selectItem = (value: string) => {
    setItemId(value);
    const selected = items.find((item) => item.id === value);
    if (selected) {
      setCostPrice(String(selected.costPriceMinor / scale));
      setSalePrice(String(selected.salePriceMinor / scale));
    }
  };

  const submit = async () => {
    if (pending) return;
    const cost = Number(costPrice);
    const sale = Number(salePrice);

    if (!Number.isFinite(cost) || !Number.isFinite(sale)) {
      setError("Enter valid cost and sale prices.");
      return;
    }

    setPending(true);
    setError("");

    const result = await receivePharmacyStockAction({
      itemId,
      batchNo,
      expiryDate,
      quantity,
      costPriceMinor: Math.round(cost * scale),
      salePriceMinor: Math.round(sale * scale),
      currency,
      notes,
    });

    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({ title: "Stock received", variant: "success" });
    onSaved();
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Receive Stock</DialogTitle>
          <DialogDescription>
            Add a batch with expiry and prices. Stock is recorded in the movement ledger.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Label htmlFor="receive-item" className="text-xs text-muted-foreground">
              Medicine
            </Label>
            <select
              id="receive-item"
              value={itemId}
              onChange={(event) => selectItem(event.target.value)}
              className="mt-1 w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
            >
              <option value="">Select a medicine...</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.sku})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="receive-batch" className="text-xs text-muted-foreground">
              Batch number
            </Label>
            <Input
              id="receive-batch"
              value={batchNo}
              onChange={(event) => setBatchNo(event.target.value)}
              className="mt-1 h-9"
              maxLength={50}
            />
          </div>
          <div>
            <Label htmlFor="receive-expiry" className="text-xs text-muted-foreground">
              Expiry date
            </Label>
            <Input
              id="receive-expiry"
              type="date"
              value={expiryDate}
              onChange={(event) => setExpiryDate(event.target.value)}
              className="mt-1 h-9"
            />
          </div>
          <div>
            <Label htmlFor="receive-quantity" className="text-xs text-muted-foreground">
              Quantity
            </Label>
            <Input
              id="receive-quantity"
              type="number"
              min={1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="mt-1 h-9"
            />
          </div>
          <div>
            <Label htmlFor="receive-cost" className="text-xs text-muted-foreground">
              Cost per unit ({currency})
            </Label>
            <Input
              id="receive-cost"
              type="number"
              min={0}
              step="0.01"
              value={costPrice}
              onChange={(event) => setCostPrice(event.target.value)}
              className="mt-1 h-9"
            />
          </div>
          <div>
            <Label htmlFor="receive-price" className="text-xs text-muted-foreground">
              Sale price ({currency})
            </Label>
            <Input
              id="receive-price"
              type="number"
              min={0}
              step="0.01"
              value={salePrice}
              onChange={(event) => setSalePrice(event.target.value)}
              className="mt-1 h-9"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="receive-notes" className="text-xs text-muted-foreground">
              Notes
            </Label>
            <Input
              id="receive-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Supplier or delivery reference"
              className="mt-1 h-9"
              maxLength={500}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            onClick={() => void submit()}
            disabled={pending || !itemId || !batchNo.trim() || !expiryDate || !quantity}
          >
            {pending ? "Receiving..." : "Receive Stock"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewSaleDialog({
  items,
  currency,
  onClose,
  onSaved,
}: {
  items: PharmacyItem[];
  currency: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { pushToast } = useAppStore();
  const [patients, setPatients] = useState<PharmacyPatient[]>([]);
  const [patientsError, setPatientsError] = useState("");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<{ itemId: string; quantity: number }[]>([]);
  const [patientId, setPatientId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [walkInCustomerId, setWalkInCustomerId] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<
    { id: string; name: string; phone: string | null }[]
  >([]);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAYMENT_METHOD_VALUES)[number]>("cash");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;

    listPharmacyPatientsAction().then((result) => {
      if (!active) return;
      if (result.ok) {
        setPatients(result.patients);
        setPatientsError("");
      } else {
        setPatients([]);
        setPatientsError(result.error);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const available = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (item.stock <= 0) return false;
      if (!query) return true;
      return [item.name, item.genericName, item.sku, item.strength]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [items, search]);

  const cartLines = useMemo(
    () =>
      cart
        .map((line) => {
          const item = items.find((entry) => entry.id === line.itemId);
          return item ? { ...line, item, total: item.salePriceMinor * line.quantity } : null;
        })
        .filter((line): line is NonNullable<typeof line> => line !== null),
    [cart, items],
  );

  const subtotal = cartLines.reduce((sum, line) => sum + line.total, 0);

  const addItem = (item: PharmacyItem) => {
    if (item.stock <= 0) return;
    setCart((current) => {
      const existing = current.find((line) => line.itemId === item.id);
      if (existing) {
        return current.map((line) =>
          line.itemId === item.id
            ? { ...line, quantity: Math.min(line.quantity + 1, item.stock) }
            : line,
        );
      }
      return [...current, { itemId: item.id, quantity: 1 }];
    });
  };

  const setQuantity = (itemId: string, quantity: number) => {
    const item = items.find((entry) => entry.id === itemId);
    if (!item) return;
    const next = Math.max(1, Math.min(quantity, item.stock));
    setCart((current) =>
      current.map((line) => (line.itemId === itemId ? { ...line, quantity: next } : line)),
    );
  };

  const removeLine = (itemId: string) => {
    setCart((current) => current.filter((line) => line.itemId !== itemId));
  };

  const handleCustomerSearch = async () => {
    if (searchingCustomers) return;
    setSearchingCustomers(true);
    const result = await searchPharmacyCustomersAction({ query: customerQuery });
    setSearchingCustomers(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setError("");
    setCustomerResults(result.customers);
  };

  const selectCustomer = (id: string) => {
    setWalkInCustomerId(id);
    const found = customerResults.find((customer) => customer.id === id);
    setCustomerName(found?.name ?? "");
    setCustomerPhone(found?.phone ?? "");
  };

  const submit = async () => {
    if (pending) return;
    if (!patientId && !walkInCustomerId && !customerName.trim()) {
      setError("Enter the walk-in customer name or select an existing customer.");
      return;
    }

    setPending(true);
    setError("");

    const result = await createPharmacySaleAction({
      items: cart,
      patientId: patientId || undefined,
      walkInCustomerId: patientId ? undefined : walkInCustomerId || undefined,
      customerName: patientId ? undefined : customerName,
      customerPhone: patientId ? undefined : customerPhone,
      paymentMethod: patientId ? paymentMethod : undefined,
      discountMinor: 0,
      notes,
    });

    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({
      title: patientId ? "Sale completed" : "Invoice created for cashier",
      description: patientId ? undefined : "Collect payment at the cashier.",
      variant: "success",
    });
    onSaved();
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>New Pharmacy Sale</DialogTitle>
          <DialogDescription>
            Build a cart and deduct stock using first-expiry batches. Walk-in sales create
            an unpaid invoice for the cashier; patient sales take payment here.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        {patientsError && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            {patientsError}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search medicines to add..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-9 h-9"
              />
            </div>
            <div className="max-h-[320px] overflow-y-auto rounded-lg border border-border divide-y divide-border/60">
              {available.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">
                  No medicines with available stock.
                </p>
              ) : (
                available.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addItem(item)}
                    className="w-full flex items-center justify-between gap-2 p-2.5 text-left hover:bg-accent/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{item.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {[item.strength, item.genericName].filter(Boolean).join(" · ")} ·{" "}
                        {item.stock} in stock
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums shrink-0">
                      {money(item.salePriceMinor, item.currency)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-lg border border-border/60 p-3 space-y-2 min-h-[120px]">
              {cartLines.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  Cart is empty. Pick a medicine to begin.
                </p>
              ) : (
                cartLines.map((line) => (
                  <div key={line.itemId} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate">{line.item.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {money(line.item.salePriceMinor, currency)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() => setQuantity(line.itemId, line.quantity - 1)}
                      >
                        −
                      </Button>
                      <Input
                        type="number"
                        min={1}
                        max={line.item.stock}
                        value={line.quantity}
                        onChange={(event) =>
                          setQuantity(line.itemId, Number(event.target.value) || 1)
                        }
                        className="h-6 w-14 px-1 text-center text-xs"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() => setQuantity(line.itemId, line.quantity + 1)}
                      >
                        +
                      </Button>
                    </div>
                    <span className="text-xs font-semibold tabular-nums w-20 text-right">
                      {money(line.total, currency)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1 text-[10px] text-rose-600"
                      onClick={() => removeLine(line.itemId)}
                    >
                      Remove
                    </Button>
                  </div>
                ))
              )}
            </div>

            <div>
              <Label htmlFor="sale-patient" className="text-xs text-muted-foreground">
                Patient (optional)
              </Label>
              <select
                id="sale-patient"
                value={patientId}
                onChange={(event) => setPatientId(event.target.value)}
                className="mt-1 w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
              >
                <option value="">Walk-in / no patient record</option>
                {patients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.name} ({patient.mrn})
                  </option>
                ))}
              </select>
            </div>

            {!patientId && (
              <div className="space-y-2 rounded-lg border border-border/60 p-3">
                <Label htmlFor="sale-customer-search" className="text-xs text-muted-foreground">
                  Walk-in customer
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="sale-customer-search"
                    value={customerQuery}
                    onChange={(event) => setCustomerQuery(event.target.value)}
                    placeholder="Search name or phone..."
                    className="h-9"
                    maxLength={120}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 shrink-0"
                    onClick={() => void handleCustomerSearch()}
                    disabled={searchingCustomers}
                  >
                    <Search className="h-4 w-4 mr-1.5" />
                    {searchingCustomers ? "Searching..." : "Search"}
                  </Button>
                </div>

                {customerResults.length > 0 && (
                  <select
                    value={walkInCustomerId}
                    onChange={(event) => selectCustomer(event.target.value)}
                    className="w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
                    aria-label="Existing walk-in customers"
                  >
                    <option value="">Create a new customer</option>
                    {customerResults.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                        {customer.phone ? ` - ${customer.phone}` : ""}
                      </option>
                    ))}
                  </select>
                )}

                {walkInCustomerId ? (
                  <div className="rounded-md border border-brand-200 bg-brand-50 p-3">
                    <p className="text-sm font-medium text-brand-700">{customerName}</p>
                    <p className="mt-0.5 text-xs text-brand-600">
                      {customerPhone || "No phone on file"}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-1 h-7 px-2 text-xs"
                      onClick={() => {
                        setWalkInCustomerId("");
                        setCustomerName("");
                        setCustomerPhone("");
                      }}
                    >
                      Use a new customer
                    </Button>
                  </div>
                ) : (
                  <>
                    <div>
                      <Label
                        htmlFor="sale-customer-name"
                        className="text-xs text-muted-foreground"
                      >
                        Name
                      </Label>
                      <Input
                        id="sale-customer-name"
                        value={customerName}
                        onChange={(event) => setCustomerName(event.target.value)}
                        placeholder="Customer name"
                        className="mt-1 h-9"
                        maxLength={120}
                      />
                    </div>
                    <div>
                      <Label
                        htmlFor="sale-customer-phone"
                        className="text-xs text-muted-foreground"
                      >
                        Phone (optional)
                      </Label>
                      <Input
                        id="sale-customer-phone"
                        value={customerPhone}
                        onChange={(event) => setCustomerPhone(event.target.value)}
                        placeholder="Phone number"
                        className="mt-1 h-9"
                        maxLength={40}
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {patientId ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="sale-payment" className="text-xs text-muted-foreground">
                    Payment
                  </Label>
                  <select
                    id="sale-payment"
                    value={paymentMethod}
                    onChange={(event) =>
                      setPaymentMethod(
                        event.target.value as (typeof PAYMENT_METHOD_VALUES)[number],
                      )
                    }
                    className="mt-1 w-full h-9 rounded-md border border-border bg-card px-2 text-sm"
                  >
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="sale-notes" className="text-xs text-muted-foreground">
                    Note
                  </Label>
                  <Input
                    id="sale-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className="mt-1 h-9"
                    maxLength={500}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  Walk-in sales create an unpaid invoice. Collect payment at the cashier.
                </div>
                <div>
                  <Label htmlFor="sale-notes" className="text-xs text-muted-foreground">
                    Note
                  </Label>
                  <Input
                    id="sale-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className="mt-1 h-9"
                    maxLength={500}
                  />
                </div>
              </div>
            )}

            <div className="rounded-lg bg-accent/40 p-3 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-lg font-bold tabular-nums">{money(subtotal, currency)}</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            onClick={() => void submit()}
            disabled={pending || cart.length === 0}
          >
            {pending ? "Completing..." : "Complete Sale"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DispenseDialog({
  target,
  items,
  canReleaseUnpaid,
  onClose,
  onSaved,
}: {
  target: DispenseTarget;
  items: PharmacyItem[];
  canReleaseUnpaid: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const remaining = Math.max(target.item.quantity - target.item.dispensedQuantity, 0);
  const defaultItemId =
    target.item.itemId ??
    items.find((item) => item.medicineId === target.item.medicineId)?.id ??
    items.find((item) => item.name.toLowerCase() === target.item.medicationName.toLowerCase())
      ?.id ??
    "";
  const [quantity, setQuantity] = useState(String(remaining));
  const [itemId, setItemId] = useState(defaultItemId);
  const [substitutionReason, setSubstitutionReason] = useState("");
  const [releaseUnpaid, setReleaseUnpaid] = useState(false);
  const [releaseReason, setReleaseReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const selectedItem = items.find((item) => item.id === itemId);
  const isSubstitution = selectedItem
    ? selectedItem.id !== target.item.itemId &&
      (target.item.medicineId === null ||
        selectedItem.medicineId !== target.item.medicineId)
    : false;

  const submit = async () => {
    if (pending) return;
    setPending(true);
    setError("");

    const result = await dispensePrescriptionItemAction({
      prescriptionItemId: target.item.id,
      quantity: Number(quantity),
      itemId: itemId || undefined,
      substitutionReason: substitutionReason.trim() || undefined,
      releaseUnpaid,
      releaseReason: releaseReason.trim() || undefined,
    });

    setPending(false);
    if (!result.ok) {
      const message =
        result.error === "payment_required"
          ? "Payment is required before dispensing. Collect payment at the cashier, or release without payment with a reason."
          : result.error === "substitution_reason_required"
            ? "Enter a reason for the substitution."
            : result.error === "substitution_not_allowed"
              ? "Substitution is not allowed for this prescription."
              : result.error;
      setError(message);
      return;
    }

    onSaved();
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Dispense Medicine</DialogTitle>
          <DialogDescription>
            {target.item.medicationName} for {target.prescription.patientName}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Prescribed</span>
            <span className="font-semibold tabular-nums">{target.item.quantity}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Already dispensed</span>
            <span className="font-semibold tabular-nums">
              {target.item.dispensedQuantity}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Remaining</span>
            <span className="font-semibold tabular-nums text-brand-600">{remaining}</span>
          </div>
          <div className="pt-2">
            <Label htmlFor="dispense-item" className="text-xs text-muted-foreground">
              Dispense from catalog
            </Label>
            <select
              id="dispense-item"
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
              className="mt-1 w-full h-9 px-3 rounded-lg border border-border bg-card text-sm"
            >
              <option value="">Select medicine...</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.strength ? ` ${item.strength}` : ""} · {item.stock} in stock
                </option>
              ))}
            </select>
          </div>
          {isSubstitution && (
            <div className="pt-1">
              <Label htmlFor="substitution-reason" className="text-xs text-muted-foreground">
                Substitution reason
              </Label>
              <Input
                id="substitution-reason"
                value={substitutionReason}
                onChange={(event) => setSubstitutionReason(event.target.value)}
                placeholder="Why is a different medicine being dispensed?"
                className="mt-1 h-9"
              />
            </div>
          )}
          <div className="pt-2">
            <Label htmlFor="dispense-quantity" className="text-xs text-muted-foreground">
              Quantity to dispense
            </Label>
            <Input
              id="dispense-quantity"
              type="number"
              min={1}
              max={remaining}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="mt-1 h-9"
            />
          </div>
          {canReleaseUnpaid && target.item.paymentStatus !== "paid" && (
            <div className="pt-2 space-y-1">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={releaseUnpaid}
                  onChange={(event) => setReleaseUnpaid(event.target.checked)}
                />
                Release without payment (audited override)
              </label>
              {releaseUnpaid && (
                <Input
                  value={releaseReason}
                  onChange={(event) => setReleaseReason(event.target.value)}
                  placeholder="Reason for releasing unpaid"
                  className="h-9"
                />
              )}
            </div>
          )}
          {target.item.instructions && (
            <p className="text-muted-foreground pt-1">
              Instructions: {target.item.instructions}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-brand-600 hover:bg-brand-700"
            onClick={() => void submit()}
            disabled={
              pending ||
              !itemId ||
              Number(quantity) < 1 ||
              Number(quantity) > remaining ||
              (isSubstitution && !substitutionReason.trim()) ||
              (releaseUnpaid && !releaseReason.trim())
            }
          >
            {pending ? "Dispensing..." : "Dispense"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MiniStat({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  icon: typeof DollarSign;
  accent: string;
}) {
  return (
    <Card className="border-border/60 shadow-soft rounded-xl p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${accent}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-lg font-bold tabular-nums">{value}</p>
        <p className="text-[11px] text-muted-foreground uppercase tracking-wide">{label}</p>
      </div>
    </Card>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="text-left px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </th>
  );
}

function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-3 py-2.5">{children}</td>;
}
