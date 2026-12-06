import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { scrubSensitiveData } from "./logger";

describe("logger PHI scrubbing", () => {
  it("redacts sensitive keys recursively", () => {
    const scrubbed = scrubSensitiveData({
      hospitalId: "hosp-1",
      password: "secret-password",
      patient: {
        id: "p-1",
        full_name: "Alice Doe",
        mrn: "MRN-1001",
        phone: "+15551234567",
        email: "alice@example.com",
      },
      safeCode: "OK",
    }) as Record<string, unknown>;

    expect(scrubbed.hospitalId).toBe("hosp-1");
    expect(scrubbed.password).toBe("[REDACTED]");
    expect(scrubbed.safeCode).toBe("OK");

    const patient = scrubbed.patient as Record<string, unknown>;
    expect(patient.id).toBe("p-1");
    expect(patient.full_name).toBe("[REDACTED]");
    expect(patient.mrn).toBe("[REDACTED]");
    expect(patient.phone).toBe("[REDACTED]");
    expect(patient.email).toBe("[REDACTED]");
  });

  it("serializes Error instances safely without extra properties", () => {
    const err = new Error("Database timeout");
    expect(scrubSensitiveData(err)).toEqual({
      name: "Error",
      message: "Database timeout",
    });
  });
});
