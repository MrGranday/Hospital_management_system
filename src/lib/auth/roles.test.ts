import { describe, expect, it } from "vitest";

import { getAllowedPagesForRole, getNavForRole } from "./roles";

describe("role navigation", () => {
  it("keeps hospital admin sidebar to at most six items", () => {
    expect(getNavForRole("hospital_admin", true).length).toBeLessThanOrEqual(6);
    expect(getNavForRole("hospital_admin", false).length).toBeLessThanOrEqual(6);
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
