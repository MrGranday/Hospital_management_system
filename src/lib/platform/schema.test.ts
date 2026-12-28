import { describe, expect, it } from "vitest";

import {
  hospitalAdminCreateSchema,
  hospitalCreateSchema,
  hospitalUpdateSchema,
} from "./schema";

describe("platform schemas", () => {
  it("accepts a valid hospital creation payload with AF defaults", () => {
    const parsed = hospitalCreateSchema.safeParse({
      code: "kabul-central",
      nameEn: "Kabul Central Clinic",
      nameLocal: "کلینیک مرکزی کابل",
      address: "Shahr-e-Naw, Kabul",
      phones: "0700111222, 0700333444",
      hasIpd: true,
      adminUsername: "admin",
      adminFullName: "Ahmad Khan",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.timezone).toBe("Asia/Kabul");
      expect(parsed.data.currency).toBe("AFN");
      expect(parsed.data.phones).toEqual(["0700111222", "0700333444"]);
    }
  });

  it("rejects reserved hospital code 'platform'", () => {
    const parsed = hospitalCreateSchema.safeParse({
      code: "platform",
      nameEn: "Platform Clinic",
      adminUsername: "admin",
      adminFullName: "Ahmad Khan",
    });
    expect(parsed.success).toBe(false);
  });

  it("validates hospital update payload", () => {
    const parsed = hospitalUpdateSchema.safeParse({
      hospitalId: "11111111-1111-4111-8111-111111111111",
      nameEn: "Updated Hospital",
      nameLocal: "",
      address: "Kabul",
      phones: "0700999888",
      hasIpd: false,
      timezone: "Asia/Kabul",
      currency: "AFN",
    });
    expect(parsed.success).toBe(true);
  });

  it("validates hospital admin creation payload", () => {
    const parsed = hospitalAdminCreateSchema.safeParse({
      username: "admin2",
      fullName: "Second Admin",
    });
    expect(parsed.success).toBe(true);
  });
});
