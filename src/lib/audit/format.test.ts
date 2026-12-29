import { describe, expect, it } from "vitest";

import {
  AUDIT_FUNCTIONALITIES,
  auditActionLabel,
  auditFieldChanges,
  auditFieldDisplay,
  auditFunctionalityForTable,
  auditRecordSummary,
  auditTablesForFunctionality,
  isAuditFunctionalityKey,
} from "./format";

describe("audit format helpers", () => {
  it("maps valid functionality keys to tables and rejects unknown keys", () => {
    expect(isAuditFunctionalityKey("patients")).toBe(true);
    expect(auditTablesForFunctionality("patients")).toEqual(["public.patients"]);
    expect(auditTablesForFunctionality("pharmacy")).toContain("public.dispensations");
    expect(isAuditFunctionalityKey("not-a-module")).toBe(false);
    expect(auditTablesForFunctionality("not-a-module")).toBeNull();
    expect(AUDIT_FUNCTIONALITIES.length).toBeGreaterThan(5);
  });

  it("resolves table names to their functionality and falls back to Other", () => {
    expect(auditFunctionalityForTable("public.patients")).toEqual({
      key: "patients",
      label: "Patients",
    });
    expect(auditFunctionalityForTable("public.expenses")).toEqual({
      key: "finance",
      label: "Finance",
    });
    expect(auditFunctionalityForTable("unknown.table")).toEqual({
      key: "other",
      label: "Other",
    });
  });

  it("labels audit actions", () => {
    expect(auditActionLabel("INSERT")).toBe("Created");
    expect(auditActionLabel("UPDATE")).toBe("Updated");
    expect(auditActionLabel("DELETE")).toBe("Deleted");
    expect(auditActionLabel("OTHER")).toBe("OTHER");
  });

  it("summarizes a deleted patient from the before snapshot", () => {
    const summary = auditRecordSummary(
      "public.patients",
      {
        full_name: "Ahmad Zia",
        mrn: "P-0001",
        father_name: "Karim",
        phone: "0700000000",
        age_years: 34,
        sex: "male",
        address: "Kabul",
      },
      null,
    );
    expect(summary).toContain("Ahmad Zia");
    expect(summary).toContain("P-0001");
    expect(summary).toContain("Karim");
    expect(summary).toContain("0700000000");
    expect(summary).toContain("Kabul");
  });

  it("reports only changed fields and formats empty values safely", () => {
    expect(
      auditFieldChanges(
        { full_name: "Old Name", phone: "111", note: null },
        { full_name: "New Name", phone: "111", note: "Updated" },
      ),
    ).toEqual([
      { field: "full_name", before: "Old Name", after: "New Name" },
      { field: "note", before: null, after: "Updated" },
    ]);
    expect(auditFieldDisplay(null)).toBe("—");
    expect(auditFieldDisplay("")).toBe("—");
    expect(auditFieldDisplay(42)).toBe("42");
    expect(auditFieldDisplay({ a: 1 })).toBe('{"a":1}');
  });
});
