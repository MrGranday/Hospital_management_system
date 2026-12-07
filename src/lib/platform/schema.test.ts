import { describe, expect, it } from "vitest";

import {
  hospitalAdminCreateSchema,
  hospitalCreateSchema,
  hospitalStatusChangeSchema,
  hospitalUpdateSchema,
} from "@/lib/platform/schema";

const validInput = {
  code: "alnoor",
  name: "Al Noor Hospital",
  country: "eg",
  timezone: "Africa/Cairo",
  currency: "egp",
  taxRate: "14",
  address: "12 Nile Street, Cairo",
  phone: "+20 2 1234 5678",
  modules: ["opd", "pharmacy"],
  adminUsername: "admin",
  adminFullName: "Hospital Administrator",
};

describe("hospitalCreateSchema", () => {
  it("normalizes country, currency and codes", () => {
    const parsed = hospitalCreateSchema.parse(validInput);
    expect(parsed.country).toBe("EG");
    expect(parsed.currency).toBe("EGP");
    expect(parsed.code).toBe("alnoor");
    expect(parsed.taxRate).toBe(14);
  });

  it("defaults optional fields", () => {
    const parsed = hospitalCreateSchema.parse({
      code: "alnoor",
      name: "Al Noor Hospital",
      country: "EG",
      timezone: "Africa/Cairo",
      currency: "EGP",
      adminUsername: "admin",
      adminFullName: "Hospital Administrator",
    });
    expect(parsed.taxRate).toBe(0);
    expect(parsed.address).toBe("");
    expect(parsed.phone).toBe("");
    expect(parsed.modules).toEqual([]);
  });

  it("rejects the reserved platform code", () => {
    expect(hospitalCreateSchema.safeParse({ ...validInput, code: "platform" }).success).toBe(false);
  });

  it("rejects codes shorter than three characters", () => {
    expect(hospitalCreateSchema.safeParse({ ...validInput, code: "ab" }).success).toBe(false);
  });

  it("rejects an unknown timezone", () => {
    expect(
      hospitalCreateSchema.safeParse({ ...validInput, timezone: "Mars/Olympus" }).success,
    ).toBe(false);
  });

  it("rejects malformed country and currency codes", () => {
    expect(hospitalCreateSchema.safeParse({ ...validInput, country: "EGY" }).success).toBe(false);
    expect(hospitalCreateSchema.safeParse({ ...validInput, currency: "E" }).success).toBe(false);
  });

  it("rejects an invalid tax rate", () => {
    expect(hospitalCreateSchema.safeParse({ ...validInput, taxRate: "101" }).success).toBe(false);
    expect(hospitalCreateSchema.safeParse({ ...validInput, taxRate: "-1" }).success).toBe(false);
  });

  it("rejects an invalid phone number", () => {
    expect(hospitalCreateSchema.safeParse({ ...validInput, phone: "abc" }).success).toBe(false);
  });
});

describe("hospitalUpdateSchema", () => {
  const hospitalId = "00000000-0000-4000-8000-000000000001";
  const updateInput = {
    hospitalId,
    name: "Al Noor Hospital",
    country: "eg",
    timezone: "Africa/Cairo",
    currency: "egp",
    taxRate: "14",
    address: "12 Nile Street, Cairo",
    phone: "+20 2 1234 5678",
  };

  it("normalizes the editable hospital fields", () => {
    const parsed = hospitalUpdateSchema.parse(updateInput);
    expect(parsed.country).toBe("EG");
    expect(parsed.currency).toBe("EGP");
    expect(parsed.taxRate).toBe(14);
  });

  it("allows optional address and phone to be cleared", () => {
    const parsed = hospitalUpdateSchema.parse({
      ...updateInput,
      address: "",
      phone: "",
    });
    expect(parsed.address).toBe("");
    expect(parsed.phone).toBe("");
  });

  it("rejects an invalid hospital id", () => {
    expect(hospitalUpdateSchema.safeParse({ ...updateInput, hospitalId: "not-a-uuid" }).success).toBe(
      false,
    );
  });

  it("rejects an unknown timezone or invalid tax rate", () => {
    expect(
      hospitalUpdateSchema.safeParse({ ...updateInput, timezone: "Mars/Olympus" }).success,
    ).toBe(false);
    expect(hospitalUpdateSchema.safeParse({ ...updateInput, taxRate: "101" }).success).toBe(false);
  });
});

describe("hospitalAdminCreateSchema", () => {
  it("accepts a valid additional administrator", () => {
    const parsed = hospitalAdminCreateSchema.safeParse({
      username: "dr.sara",
      fullName: "Dr Sara Hassan",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an invalid username", () => {
    expect(
      hospitalAdminCreateSchema.safeParse({ username: "Dr Sara", fullName: "Sara Hassan" })
        .success,
    ).toBe(false);
  });

  it("rejects a missing full name", () => {
    expect(
      hospitalAdminCreateSchema.safeParse({ username: "sara", fullName: " " }).success,
    ).toBe(false);
  });
});

describe("hospitalStatusChangeSchema", () => {
  it("accepts archived with a reason", () => {
    const parsed = hospitalStatusChangeSchema.safeParse({
      hospitalId: "00000000-0000-4000-8000-000000000001",
      status: "archived",
      reason: "Hospital closed permanently",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an unknown status", () => {
    expect(
      hospitalStatusChangeSchema.safeParse({
        hospitalId: "00000000-0000-4000-8000-000000000001",
        status: "deleted",
      }).success,
    ).toBe(false);
  });
});
