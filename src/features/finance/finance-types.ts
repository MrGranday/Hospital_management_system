export type ExpenseStatus = "pending" | "paid" | "overdue" | "void";

export type ExpensePaymentMethod = "cash" | "card" | "transfer" | "cheque" | "other";

export type FinanceExpense = {
  id: string;
  expenseNo: string;
  category: string;
  description: string;
  amountMinor: number;
  currency: string;
  vendor: string | null;
  paymentMethod: ExpensePaymentMethod;
  status: ExpenseStatus;
  expenseDate: string;
  paidAt: string | null;
  notes: string | null;
};

export type FinanceInvoice = {
  id: string;
  number: string;
  patientName: string;
  status: string;
  issuedAt: string | null;
  createdAt: string;
  totalMinor: number;
  paidMinor: number;
  creditMinor: number;
  balanceMinor: number;
  currency: string;
};

export type FinanceTrendPoint = {
  key: string;
  label: string;
  revenueMinor: number;
  expenseMinor: number;
  profitMinor: number;
};

export type FinanceCategorySlice = {
  category: string;
  amountMinor: number;
};

export type FinanceMethodSlice = {
  method: ExpensePaymentMethod;
  label: string;
  amountMinor: number;
};

export type FinanceStats = {
  revenueMonthMinor: number;
  collectedTodayMinor: number;
  outstandingMinor: number;
  expenseMonthMinor: number;
  pendingExpenseMinor: number;
  netMonthMinor: number;
  invoiceCount: number;
  unpaidInvoiceCount: number;
};

export type FinanceCapabilities = {
  canCreateExpense: boolean;
  canPayExpense: boolean;
  canReadInvoices: boolean;
  canExport: boolean;
};

export type FinanceSnapshot = {
  currency: string;
  expenses: FinanceExpense[];
  invoices: FinanceInvoice[];
  trend: FinanceTrendPoint[];
  byCategory: FinanceCategorySlice[];
  byMethod: FinanceMethodSlice[];
  stats: FinanceStats;
  capabilities: FinanceCapabilities;
};

export type FinanceSnapshotResult =
  | { ok: true; snapshot: FinanceSnapshot }
  | { ok: false; error: string };
