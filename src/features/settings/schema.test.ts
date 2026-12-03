import { describe, expect, it } from "vitest";

import {
  hospitalProfileSchema,
  notificationPreferencesSchema,
} from "@/features/settings/schema";

describe("hospitalProfileSchema", () => {
  it("accepts a valid profile and normalizes currency", () => {
    const parsed = hospitalProfileSchema.parse({
      name: " Al Noor Hospital ",
      address: "Kabul",
      phone: "+93 700 000 000",
      country: "Afghanistan",
      timezone: "Asia/Kabul",
      currency: "afn",
      taxRate: "2.5",
    });

    expect(parsed.name).toBe("Al Noor Hospital");
    expect(parsed.currency).toBe("AFN");
    expect(parsed.taxRate).toBe(2.5);
  });

  it("defaults blank optional text fields", () => {
    const parsed = hospitalProfileSchema.parse({
      name: "Al Noor Hospital",
      timezone: "Asia/Kabul",
      currency: "AFN",
      taxRate: 0,
    });

    expect(parsed.address).toBe("");
    expect(parsed.phone).toBe("");
    expect(parsed.country).toBe("");
  });

  it("rejects an empty name and invalid currency", () => {
    const result = hospitalProfileSchema.safeParse({
      name: " ",
      timezone: "Asia/Kabul",
      currency: "AF",
      taxRate: 0,
    });

    expect(result.success).toBe(false);
  });

  it("rejects a tax rate outside 0 to 100", () => {
    const result = hospitalProfileSchema.safeParse({
      name: "Al Noor Hospital",
      timezone: "Asia/Kabul",
      currency: "AFN",
      taxRate: 101,
    });

    expect(result.success).toBe(false);
  });
});

describe("notificationPreferencesSchema", () => {
  it("requires every preference to be a boolean", () => {
    const valid = notificationPreferencesSchema.safeParse({
      criticalPatientAlerts: true,
      lowStockWarnings: true,
      newAppointments: true,
      paymentReceipts: true,
      labResultsReady: true,
      staffScheduleChanges: true,
    });
    const invalid = notificationPreferencesSchema.safeParse({
      criticalPatientAlerts: "yes",
      lowStockWarnings: true,
      newAppointments: true,
      paymentReceipts: true,
      labResultsReady: true,
      staffScheduleChanges: true,
    });

    expect(valid.success).toBe(true);
    expect(invalid.success).toBe(false);
  });
});
