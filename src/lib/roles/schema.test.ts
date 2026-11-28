import { describe, expect, it } from "vitest";

import { roleCreateSchema, roleTemplateKeySchema } from "./schema";

describe("role schema", () => {
  it("accepts a named role with permissions", () => {
    const parsed = roleCreateSchema.parse({
      name: "  Finance Manager ",
      description: "Owns finance workflows",
      permissionKeys: ["finance:read", "billing:read"],
    });

    expect(parsed.name).toBe("Finance Manager");
    expect(parsed.permissionKeys).toEqual(["finance:read", "billing:read"]);
  });

  it("requires at least one permission", () => {
    expect(roleCreateSchema.safeParse({ name: "Ward Clerk", permissionKeys: [] }).success).toBe(
      false,
    );
  });

  it("rejects malformed permission keys", () => {
    expect(
      roleCreateSchema.safeParse({
        name: "Ward Clerk",
        permissionKeys: ["not a permission"],
      }).success,
    ).toBe(false);
  });

  it("accepts safe template keys", () => {
    expect(roleTemplateKeySchema.safeParse("lab_technician").success).toBe(true);
    expect(roleTemplateKeySchema.safeParse("super admin").success).toBe(false);
  });
});
