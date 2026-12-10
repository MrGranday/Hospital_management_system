"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Banknote,
  Building,
  CreditCard,
  DollarSign,
  Download,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { KpiCard, StatusPill } from "@/components/shared/ui-bits";
import {
  createExpenseAction,
  getFinanceSnapshotAction,
  payExpenseAction,
} from "@/features/finance/actions";
import type {
  ExpensePaymentMethod,
  ExpenseStatus,
  FinanceExpense,
  FinanceSnapshot,
} from "@/features/finance/finance-types";
import { EXPENSE_PAYMENT_METHODS } from "@/features/finance/schema";
import { formatMoney, minorUnitsPerMajor, moneyFromMajor } from "@/lib/money";
import { exportToCsv, printDoc } from "@/lib/print";
import { FinanceCompletionPanel } from "./FinanceCompletionPanel";
import { makeDocNumber } from "@/lib/ids";
import { useAppStore } from "@/store/app-store";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "expenses", label: "Expenses" },
  { key: "reports", label: "Reports" },
  { key: "cash-ops", label: "Shifts, Credit & Rates" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const EXPENSE_STATUS: Record<
  ExpenseStatus,
  { status: "success" | "warning" | "danger" | "neutral"; label: string }
> = {
  paid: { status: "success", label: "Paid" },
  pending: { status: "warning", label: "Pending" },
  overdue: { status: "danger", label: "Overdue" },
  void: { status: "neutral", label: "Void" },
};

const METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  transfer: "Bank transfer",
  cheque: "Cheque",
  other: "Other",
};

const METHOD_COLORS = [
  "oklch(0.535 0.195 245)",
  "oklch(0.62 0.150 155)",
  "oklch(0.72 0.160 75)",
  "oklch(0.58 0.150 290)",
  "oklch(0.65 0.200 15)",
];

const PAYMENT_ICONS: Record<ExpensePaymentMethod, React.ElementType> = {
  cash: Banknote,
  card: CreditCard,
  transfer: Building,
  cheque: DollarSign,
  other: Wallet,
};

function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

function dateLabel(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function arBucket(issuedAt: string | null): string {
  if (!issuedAt) return "Not issued";
  const days = Math.floor((Date.now() - new Date(issuedAt).getTime()) / 86_400_000);
  if (days <= 30) return "0-30 days";
  if (days <= 60) return "31-60 days";
  if (days <= 90) return "61-90 days";
  return "90+ days";
}

export default function Finance() {
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");
  const [snapshot, setSnapshot] = useState<FinanceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const { pushToast } = useAppStore();

  useEffect(() => {
    let active = true;
    getFinanceSnapshotAction()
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
        setLoadError("Could not load finance data. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const reload = useCallback(() => {
    setLoading(true);
    setRefreshKey((value) => value + 1);
  }, []);

  const currency = snapshot?.currency ?? "AFN";
  const unit = minorUnitsPerMajor(currency);
  const money = (amountMinor: number) => formatMoney({ amountMinor, currency });

  const filteredExpenses = useMemo(() => {
    const rows = snapshot?.expenses ?? [];
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(
      (expense) =>
        expense.description.toLowerCase().includes(query) ||
        expense.category.toLowerCase().includes(query) ||
        (expense.vendor ?? "").toLowerCase().includes(query) ||
        expense.expenseNo.toLowerCase().includes(query),
    );
  }, [snapshot, search]);

  const chartTrend = useMemo(
    () =>
      (snapshot?.trend ?? []).map((point) => ({
        label: point.label,
        revenue: point.revenueMinor / unit,
        expense: point.expenseMinor / unit,
        profit: point.profitMinor / unit,
      })),
    [snapshot, unit],
  );

  const categoryData = useMemo(
    () =>
      (snapshot?.byCategory ?? []).map((slice) => ({
        category: slice.category,
        amount: slice.amountMinor / unit,
      })),
    [snapshot, unit],
  );

  const methodData = useMemo(
    () =>
      (snapshot?.byMethod ?? []).map((slice) => ({
        name: slice.label,
        value: slice.amountMinor / unit,
      })),
    [snapshot, unit],
  );

  const arData = useMemo(() => {
    const buckets = new Map<string, number>();
    for (const invoice of snapshot?.invoices ?? []) {
      if (invoice.balanceMinor <= 0) continue;
      const key = arBucket(invoice.issuedAt);
      buckets.set(key, (buckets.get(key) ?? 0) + invoice.balanceMinor);
    }
    return Array.from(buckets.entries()).map(([bucket, amountMinor]) => ({
      bucket,
      amountMinor,
    }));
  }, [snapshot]);

  const pay = async (expense: FinanceExpense) => {
    const result = await payExpenseAction(expense.id);
    if (result.ok) {
      pushToast({ title: "Expense marked as paid.", variant: "success" });
      reload();
    } else {
      pushToast({ title: result.error, variant: "danger" });
    }
  };

  const exportPnl = () => {
    if (!snapshot) return;
    const rows = snapshot.trend.map((point) => ({
      month: point.label,
      revenue: point.revenueMinor / unit,
      expenses: point.expenseMinor / unit,
      net: point.profitMinor / unit,
      currency,
    }));
    exportToCsv("profit-and-loss.csv", rows);
    pushToast({ title: "P&L exported", description: "profit-and-loss.csv", variant: "success" });
  };

  const generateReport = (title: string) => {
    if (!snapshot) return;
    const stats = snapshot.stats;
    let body = "";
    if (title === "Monthly P&L Statement") {
      body = snapshot.trend
        .map(
          (point) =>
            `<tr><td>${point.label}</td><td>${money(point.revenueMinor)}</td><td>${money(
              point.expenseMinor,
            )}</td><td>${money(point.profitMinor)}</td></tr>`,
        )
        .join("");
      body = `<h3>Monthly P&amp;L Statement</h3><table><thead><tr><th>Month</th><th>Revenue</th><th>Expenses</th><th>Net</th></tr></thead><tbody>${body}</tbody></table>`;
    } else if (title === "AR Aging Report") {
      body = arData
        .map((row) => `<tr><td>${row.bucket}</td><td>${money(row.amountMinor)}</td></tr>`)
        .join("");
      body = `<h3>AR Aging Report</h3><table><thead><tr><th>Bucket</th><th>Outstanding</th></tr></thead><tbody>${body}</tbody></table>`;
    } else if (title === "Expense Register") {
      body = snapshot.expenses
        .map(
          (expense) =>
            `<tr><td>${dateLabel(expense.expenseDate)}</td><td>${expense.description}</td><td>${
              expense.category
            }</td><td>${money(expense.amountMinor)}</td><td>${EXPENSE_STATUS[expense.status].label}</td></tr>`,
        )
        .join("");
      body = `<h3>Expense Register</h3><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount</th><th>Status</th></tr></thead><tbody>${body}</tbody></table>`;
    } else {
      body = snapshot.byMethod
        .map((row) => `<tr><td>${row.label}</td><td>${money(row.amountMinor)}</td></tr>`)
        .join("");
      body = `<h3>Cash Collections</h3><p>Collected today: ${money(
        stats.collectedTodayMinor,
      )}</p><table><thead><tr><th>Method</th><th>Last 30 days</th></tr></thead><tbody>${body}</tbody></table>`;
    }
    printDoc({
      title,
      docType: "Report",
      docNum: makeDocNumber("RPT"),
      patient: "Hospital",
      mrn: "N/A",
      date: new Date().toISOString(),
      body,
    });
    pushToast({ title: "Report ready", description: title, variant: "info" });
  };

  if (loading && !snapshot) {
    return <ModuleSkeleton kind="finance" />;
  }

  if (loadError || !snapshot) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm text-muted-foreground">{loadError || "Finance data is unavailable."}</p>
        <Button className="mt-4" variant="outline" onClick={reload}>
          Try again
        </Button>
      </Card>
    );
  }

  const stats = snapshot.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
            Finance &amp; Accounting
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Finance</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Revenue, expenses, receivables and financial reporting
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={exportPnl}
            disabled={!snapshot.capabilities.canExport}
          >
            <Download className="h-4 w-4 mr-1.5" />
            Export P&amp;L
          </Button>
          {snapshot.capabilities.canCreateExpense ? (
            <Button
              size="sm"
              className="h-9 bg-brand-600 hover:bg-brand-700 shadow-blue-glow"
              onClick={() => setExpenseOpen(true)}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Record Expense
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Revenue This Month"
          value={stats.revenueMonthMinor}
          format={money}
          icon={TrendingUp}
          accent="brand"
          sub={`${stats.invoiceCount} invoices on record`}
          delay={0}
        />
        <KpiCard
          label="Collected Today"
          value={stats.collectedTodayMinor}
          format={money}
          icon={Banknote}
          accent="emerald"
          delay={0.05}
        />
        <KpiCard
          label="Expenses This Month"
          value={stats.expenseMonthMinor}
          format={money}
          icon={TrendingDown}
          accent="rose"
          sub={`${money(stats.pendingExpenseMinor)} pending`}
          delay={0.1}
        />
        <KpiCard
          label="Net This Month"
          value={stats.netMonthMinor}
          format={money}
          icon={Wallet}
          accent={stats.netMonthMinor >= 0 ? "emerald" : "rose"}
          sub={`${money(stats.outstandingMinor)} outstanding`}
          delay={0.15}
        />
      </div>

      <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
        <div className="border-b border-border p-2 flex items-center gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.key
                  ? "bg-brand-50 text-brand-700 border border-brand-200"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === "overview" ? (
            <div className="space-y-6">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-semibold text-foreground">Profit &amp; Loss Trend</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">Last 6 months</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <LegendDot color="oklch(0.535 0.195 245)" label="Revenue" />
                    <LegendDot color="oklch(0.65 0.200 15)" label="Expense" />
                    <LegendDot color="oklch(0.62 0.150 155)" label="Profit" />
                  </div>
                </div>
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                      <XAxis dataKey="label" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          background: "white",
                          border: "1px solid oklch(0.92 0.008 255)",
                          borderRadius: "0.75rem",
                          fontSize: "12px",
                        }}
                        formatter={(value: number) => money(Math.round(value * unit))}
                      />
                      <Bar dataKey="revenue" fill="oklch(0.535 0.195 245)" radius={[4, 4, 0, 0]} barSize={16} />
                      <Bar dataKey="expense" fill="oklch(0.65 0.200 15)" radius={[4, 4, 0, 0]} barSize={16} />
                      <Bar dataKey="profit" fill="oklch(0.62 0.150 155)" radius={[4, 4, 0, 0]} barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-semibold text-foreground mb-3">Expense by Category</h3>
                  {categoryData.length === 0 ? (
                    <EmptyPanel message="No expenses recorded this month." />
                  ) : (
                    <div className="h-[240px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categoryData}
                            dataKey="amount"
                            nameKey="category"
                            innerRadius={50}
                            outerRadius={85}
                            paddingAngle={3}
                            stroke="none"
                          >
                            {categoryData.map((entry, index) => (
                              <Cell key={entry.category} fill={METHOD_COLORS[index % METHOD_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              background: "white",
                              border: "1px solid oklch(0.92 0.008 255)",
                              borderRadius: "0.5rem",
                              fontSize: "12px",
                            }}
                            formatter={(value: number) => money(Math.round(value * unit))}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-foreground mb-3">Collections by Method</h3>
                  {methodData.length === 0 ? (
                    <EmptyPanel message="No payments collected in the last 30 days." />
                  ) : (
                    <div className="h-[240px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={methodData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="financeCollection" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                          <XAxis dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{
                              background: "white",
                              border: "1px solid oklch(0.92 0.008 255)",
                              borderRadius: "0.75rem",
                              fontSize: "12px",
                            }}
                            formatter={(value: number) => money(Math.round(value * unit))}
                          />
                          <Area
                            type="monotone"
                            dataKey="value"
                            stroke="oklch(0.535 0.195 245)"
                            fill="url(#financeCollection)"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-foreground mb-3">Outstanding Receivables</h3>
                {arData.length === 0 ? (
                  <EmptyPanel message="No outstanding invoices." />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {arData.map((row) => (
                      <div key={row.bucket} className="rounded-lg bg-accent/30 border border-border/50 p-3">
                        <p className="text-xs text-muted-foreground">{row.bucket}</p>
                        <p className="text-lg font-bold tabular-nums mt-1">{money(row.amountMinor)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {activeTab === "expenses" ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="relative max-w-md w-full">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search expenses..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="pl-9 h-9"
                  />
                </div>
                {snapshot.capabilities.canCreateExpense ? (
                  <Button size="sm" className="h-9 bg-brand-600 hover:bg-brand-700" onClick={() => setExpenseOpen(true)}>
                    <Plus className="h-4 w-4 mr-1.5" /> Record Expense
                  </Button>
                ) : null}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-accent/30 border-b border-border">
                    <tr>
                      <Th>Date</Th>
                      <Th>Reference</Th>
                      <Th>Description</Th>
                      <Th>Category</Th>
                      <Th>Vendor</Th>
                      <Th>Payment</Th>
                      <Th>Amount</Th>
                      <Th>Status</Th>
                      <Th className="text-right pr-4">Action</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredExpenses.map((expense, index) => {
                      const PayIcon = PAYMENT_ICONS[expense.paymentMethod];
                      return (
                        <motion.tr
                          key={expense.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: 0.2, delay: index * 0.03 }}
                          className="border-b border-border/50 hover:bg-accent/30 transition-colors"
                        >
                          <Td><span className="text-xs text-muted-foreground">{dateLabel(expense.expenseDate)}</span></Td>
                          <Td><span className="text-xs font-mono text-muted-foreground">{expense.expenseNo}</span></Td>
                          <Td><span className="text-sm font-medium">{expense.description}</span></Td>
                          <Td><Badge variant="outline" className="text-[10px]">{expense.category}</Badge></Td>
                          <Td><span className="text-xs text-muted-foreground">{expense.vendor || "—"}</span></Td>
                          <Td>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <PayIcon className="h-3.5 w-3.5" />
                              {METHOD_LABELS[expense.paymentMethod]}
                            </div>
                          </Td>
                          <Td><span className="text-sm font-semibold tabular-nums">{money(expense.amountMinor)}</span></Td>
                          <Td><StatusPill status={EXPENSE_STATUS[expense.status].status}>{EXPENSE_STATUS[expense.status].label}</StatusPill></Td>
                          <Td className="text-right pr-4">
                            {snapshot.capabilities.canPayExpense &&
                            (expense.status === "pending" || expense.status === "overdue") ? (
                              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => pay(expense)}>
                                Mark paid
                              </Button>
                            ) : null}
                          </Td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredExpenses.length === 0 ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">
                    No expenses match this filter.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {activeTab === "reports" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: "Monthly P&L Statement",
                  desc: `${money(stats.revenueMonthMinor)} revenue against ${money(stats.expenseMonthMinor)} expenses this month`,
                  icon: TrendingUp,
                  color: "text-brand-600 bg-brand-50",
                },
                {
                  title: "AR Aging Report",
                  desc: `${money(stats.outstandingMinor)} outstanding across ${stats.unpaidInvoiceCount} invoices`,
                  icon: CreditCard,
                  color: "text-amber-600 bg-amber-50",
                },
                {
                  title: "Expense Register",
                  desc: `${snapshot.expenses.length} recorded expenses totalling ${money(
                    snapshot.expenses.reduce((sum, expense) => sum + expense.amountMinor, 0),
                  )}`,
                  icon: Banknote,
                  color: "text-rose-600 bg-rose-50",
                },
                {
                  title: "Cash Collections",
                  desc: `${money(stats.collectedTodayMinor)} collected today`,
                  icon: Wallet,
                  color: "text-emerald-600 bg-emerald-50",
                },
              ].map((report, index) => (
                <motion.div
                  key={report.title}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: index * 0.05 }}
                  whileHover={{ y: -2 }}
                >
                  <Card className="border-border/60 shadow-soft hover:shadow-premium transition-all rounded-xl p-5 h-full">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${report.color}`}>
                      <report.icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">{report.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{report.desc}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full mt-3 h-8 text-xs"
                      onClick={() => generateReport(report.title)}
                    >
                      <Download className="h-3.5 w-3.5 mr-1" />
                      Generate Report
                    </Button>
                  </Card>
                </motion.div>
              ))}
            </div>
          ) : null}

          {activeTab === "cash-ops" ? (
            <FinanceCompletionPanel currency={currency} />
          ) : null}
        </div>
      </Card>

      {expenseOpen ? (
        <ExpenseDialog
          currency={currency}
          onClose={() => setExpenseOpen(false)}
          onSaved={() => {
            setExpenseOpen(false);
            pushToast({ title: "Expense recorded.", variant: "success" });
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

function ExpenseDialog({
  currency,
  onClose,
  onSaved,
}: {
  currency: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState("Supplies");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [vendor, setVendor] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>("cash");
  const [expenseDate, setExpenseDate] = useState(todayInput());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setSaving(true);
    const result = await createExpenseAction({
      category,
      description,
      amountMinor: moneyFromMajor(Number(amount) || 0, currency).amountMinor,
      currency,
      vendor,
      paymentMethod,
      expenseDate,
      notes,
    });
    setSaving(false);
    if (result.ok) onSaved();
    else setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record Expense</DialogTitle>
          <DialogDescription>Capture a hospital expense for financial reporting.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category *">
              <Input id="expense-category" value={category} onChange={(event) => setCategory(event.target.value)} />
            </Field>
            <Field label={`Amount (${currency}) *`}>
              <Input
                id="expense-amount"
                type="number"
                min={0}
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Description *">
            <Input
              id="expense-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Diesel for backup generator"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Vendor">
              <Input id="expense-vendor" value={vendor} onChange={(event) => setVendor(event.target.value)} />
            </Field>
            <Field label="Payment method *">
              <Select value={paymentMethod} onValueChange={(value) => setPaymentMethod(value as ExpensePaymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EXPENSE_PAYMENT_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>{METHOD_LABELS[method]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Expense date *">
            <Input
              id="expense-date"
              type="date"
              value={expenseDate}
              onChange={(event) => setExpenseDate(event.target.value)}
            />
          </Field>
          <Field label="Notes">
            <Textarea id="expense-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} />
          </Field>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving} onClick={submit}>
            {saving ? "Saving..." : "Record expense"}
          </Button>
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

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="h-[240px] flex items-center justify-center rounded-lg border border-dashed border-border/60 text-sm text-muted-foreground">
      {message}
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={`text-left px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground ${className || ""}`}>
      {children}
    </th>
  );
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3 ${className || ""}`}>{children}</td>;
}
