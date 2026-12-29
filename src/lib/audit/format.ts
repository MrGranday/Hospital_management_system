export const AUDIT_FUNCTIONALITIES = [
  { key: "patients", label: "Patients", tables: ["public.patients"] },
  { key: "visits", label: "Visits", tables: ["public.visits"] },
  { key: "appointments", label: "Appointments", tables: ["public.appointments"] },
  { key: "opd", label: "Doctor / OPD", tables: ["public.checkups", "public.allergies"] },
  {
    key: "pharmacy",
    label: "Pharmacy",
    tables: [
      "public.items",
      "public.item_batches",
      "public.stock_movements",
      "public.prescriptions",
      "public.prescription_items",
      "public.dispensations",
      "public.pharmacy_sales",
      "public.pharmacy_sale_items",
    ],
  },
  {
    key: "lab",
    label: "Lab & Radiology",
    tables: ["public.lab_tests", "public.lab_orders", "public.lab_order_items"],
  },
  {
    key: "billing",
    label: "Cashier & Billing",
    tables: [
      "public.invoices",
      "public.invoice_lines",
      "public.payments",
      "public.refunds",
    ],
  },
  {
    key: "ipd",
    label: "Wards & Beds",
    tables: [
      "public.wards",
      "public.beds",
      "public.admissions",
      "public.ward_notes",
    ],
  },
  {
    key: "finance",
    label: "Finance",
    tables: ["public.expenses", "public.expense_categories"],
  },
  {
    key: "admin",
    label: "Admin Setup",
    tables: [
      "public.hospitals",
      "public.profiles",
      "public.hospital_settings",
      "public.departments",
      "public.doctor_profiles",
      "public.services",
    ],
  },
] as const;

export type AuditFunctionalityKey = (typeof AUDIT_FUNCTIONALITIES)[number]["key"];

export function isAuditFunctionalityKey(value: string): value is AuditFunctionalityKey {
  return AUDIT_FUNCTIONALITIES.some((item) => item.key === value);
}

export function auditTablesForFunctionality(key: string): string[] | null {
  if (!isAuditFunctionalityKey(key)) return null;
  const found = AUDIT_FUNCTIONALITIES.find((item) => item.key === key);
  return found ? [...found.tables] : null;
}

export function auditFunctionalityForTable(tableName: string): {
  key: string;
  label: string;
} {
  const found = AUDIT_FUNCTIONALITIES.find((item) =>
    (item.tables as readonly string[]).includes(tableName),
  );
  return found ? { key: found.key, label: found.label } : { key: "other", label: "Other" };
}

export function auditActionLabel(action: string): string {
  switch (action) {
    case "INSERT":
      return "Created";
    case "UPDATE":
      return "Updated";
    case "DELETE":
      return "Deleted";
    default:
      return action;
  }
}

function toRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function auditRecordSummary(
  tableName: string,
  before: unknown,
  after: unknown,
): string {
  const record = toRecord(after) ?? toRecord(before);
  if (!record) return "—";

  if (tableName === "public.patients") {
    const name = record.full_name ? String(record.full_name) : "";
    const mrn = record.mrn ? ` (${String(record.mrn)})` : "";
    const father = record.father_name ? `, father ${String(record.father_name)}` : "";
    const phone = record.phone ? `, phone ${String(record.phone)}` : "";
    const age = record.age_years ? `, age ${String(record.age_years)}` : "";
    const sex = record.sex ? `, ${String(record.sex)}` : "";
    const address = record.address ? `, ${String(record.address)}` : "";
    const summary = `${name}${mrn}${father}${phone}${age}${sex}${address}`;
    return summary.replace(/^, /, "") || "Patient record";
  }

  const candidates = [
    "bill_no",
    "name",
    "brand_name",
    "full_name",
    "walk_in_name",
    "description",
    "note",
    "result",
    "status",
  ];
  for (const key of candidates) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }

  return Object.keys(record).length > 0 ? `Record ${Object.keys(record).length} fields` : "—";
}

export type AuditFieldChange = {
  field: string;
  before: unknown;
  after: unknown;
};

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

export function auditFieldChanges(before: unknown, after: unknown): AuditFieldChange[] {
  const oldRecord = toRecord(before);
  const newRecord = toRecord(after);
  const keys = new Set([
    ...Object.keys(oldRecord ?? {}),
    ...Object.keys(newRecord ?? {}),
  ]);
  const changes: AuditFieldChange[] = [];
  for (const key of keys) {
    const oldValue = oldRecord?.[key];
    const newValue = newRecord?.[key];
    if (displayValue(oldValue) === displayValue(newValue)) continue;
    changes.push({ field: key, before: oldValue, after: newValue });
  }
  return changes;
}

export function auditFieldDisplay(value: unknown): string {
  return displayValue(value);
}
