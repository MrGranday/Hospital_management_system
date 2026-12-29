import { describe, expect, it } from "vitest";

import { getAllowedPagesForRole, getNavForRole } from "./roles";

describe("role navigation", () => {
  it("gives hospital admin access to every hospital tab in the sidebar", () => {
    const withIpd = getNavForRole("hospital_admin", true).map((n) => n.page);
    expect(withIpd).toEqual([
      "dashboard",
      "patients",
      "appointments",
      "opd",
      "cashier",
      "pharmacy",
      "lab",
      "ipd",
      "finance",
      "settings",
      "staff",
      "activity-log",
    ]);
    const withoutIpd = getNavForRole("hospital_admin", false).map((n) => n.page);
    expect(withoutIpd).not.toContain("ipd");
    expect(withoutIpd.length).toBe(11);
  });

  it("lets hospital admin open the cashier page for approvals", () => {
    const allowed = getAllowedPagesForRole("hospital_admin", true);
    expect(allowed).toContain("cashier");
    expect(allowed).toContain("finance");
    expect(allowed).toContain("ipd");
  });

  it("hides IPD pages for clinic mode", () => {
    expect(getAllowedPagesForRole("hospital_admin", false)).not.toContain("ipd");
    expect(getAllowedPagesForRole("ward_staff", false)).not.toContain("ipd");
    expect(getAllowedPagesForRole("ward_staff", true)).toContain("ipd");
  });

  it("keeps other roles limited to their sidebar pages", () => {
    expect(getAllowedPagesForRole("cashier", true)).toEqual(["dashboard", "cashier"]);
    expect(getAllowedPagesForRole("receptionist", true)).not.toContain("cashier");
    expect(getAllowedPagesForRole("doctor", true)).not.toContain("finance");
  });
});
