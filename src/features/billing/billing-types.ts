export type InvoiceStatus =
  | "paid"
  | "partial"
  | "unpaid"
  | "overdue"
  | "voided"
  | "draft"
  | "credited";

export type InvoiceLineUi = {
  id: string;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
};

export type InvoiceUi = {
  id: string;
  number: string;
  patientId: string;
  patientName: string;
  mrn: string;
  status: InvoiceStatus;
  issuedAt: string | null;
  createdAt: string;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  creditMinor: number;
  balanceMinor: number;
  currency: string;
  version: number;
  items: InvoiceLineUi[];
};

export type ServiceUi = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  department: string | null;
  category: string | null;
  unitPriceMinor: number;
  currency: string;
  isActive: boolean;
  isTaxable: boolean;
  version: number;
  updatedAt: string;
};

export type CashierInvoiceUi = {
  id: string;
  number: string;
  status: string;
  ownerName: string;
  ownerMrn: string | null;
  ownerPhone: string | null;
  visitId: string | null;
  totalMinor: number;
  paidMinor: number;
  creditMinor: number;
  balanceMinor: number;
  currency: string;
  issuedAt: string | null;
  createdAt: string;
};

export type CashierInvoiceDetailUi = {
  invoice: CashierInvoiceUi & {
    subtotalMinor: number;
    taxMinor: number;
    discountMinor: number;
    discountReason: string | null;
    version: number;
  };
  lines: Array<InvoiceLineUi & { department: string | null; serviceId: string | null }>;
  payments: Array<{
    id: string;
    amountMinor: number;
    method: string;
    reference: string | null;
    paidAt: string;
  }>;
  receipts: Array<{
    id: string;
    receiptNo: string;
    amountMinor: number;
    issuedAt: string;
    isCopy: boolean;
  }>;
};

export type WalkInCustomerUi = {
  id: string;
  fullName: string;
  phone: string | null;
  createdAt: string;
};

export type ChargeUi = {
  id: string;
  serviceId: string | null;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  currency: string;
  status: string;
  visitId: string | null;
  createdAt: string;
};

export type ServicePriceHistoryUi = {
  id: string;
  serviceId: string;
  oldPriceMinor: number;
  newPriceMinor: number;
  currency: string;
  reason: string | null;
  changedBy: string | null;
  changedAt: string;
};
