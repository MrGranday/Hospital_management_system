import { describe, expect, it } from "vitest";

import {
  loginInputSchema,
  loginUsernameSchema,
  passwordChangeSchema,
  toLoginIdentifier,
  toLoginUsername,
  usernameFromFullName,
} from "@/lib/auth/identifier";

describe("toLoginIdentifier", () => {
  it("builds an internal address from hospital code and username", () => {
    expect(toLoginIdentifier("alnoor", "j.whitfield")).toBe(
      "j.whitfield@alnoor.medicore.binarycode.tech",
    );
  });

  it("uses the configured internal domain", () => {
    expect(toLoginIdentifier("alnoor", "admin")).toMatch(/\.medicore\.binarycode\.tech$/);
  });
});

describe("toLoginUsername", () => {
  it("builds the email-shaped username users sign in with", () => {
    expect(toLoginUsername("osman.ghani")).toBe(
      "osman.ghani@medicore.binarycode.tech",
    );
  });

  it("does not duplicate the domain", () => {
    expect(toLoginUsername("osman.ghani@medicore.binarycode.tech")).toBe(
      "osman.ghani@medicore.binarycode.tech",
    );
  });
});

describe("usernameFromFullName", () => {
  it("turns a full name into a login username", () => {
    expect(usernameFromFullName("Dr. Mona Hassan")).toBe("dr.mona.hassan");
  });

  it("normalizes accents and punctuation", () => {
    expect(usernameFromFullName("  José  Álvarez ")).toBe("jose.alvarez");
  });

  it("keeps usernames short and usable", () => {
    expect(usernameFromFullName("A")).toBe("user");
    expect(usernameFromFullName("A".repeat(60)).length).toBeLessThanOrEqual(30);
  });
});

describe("loginInputSchema", () => {
  it("normalizes hospital code and username", () => {
    const parsed = loginInputSchema.parse({
      hospitalCode: "  AlNoor ",
      username: "  Admin ",
      password: "secret",
    });

    expect(parsed.hospitalCode).toBe("alnoor");
    expect(parsed.username).toBe("admin");
  });

  it("accepts the email-shaped username and strips the login domain", () => {
    const parsed = loginInputSchema.parse({
      hospitalCode: "alnoor",
      username: "  Osman.Ghani@MediCore.BinaryCode.Tech ",
      password: "secret",
    });

    expect(parsed.username).toBe("osman.ghani");
  });

  it("accepts a full hospital email-shaped username and strips it to the local username", () => {
    const parsed = loginInputSchema.parse({
      hospitalCode: "test-hospital",
      username: "  test.reception@test-hospital.medicore.binarycode.tech ",
      password: "secret",
    });

    expect(parsed.username).toBe("test.reception");
  });

  it("rejects usernames from another domain", () => {
    expect(
      loginInputSchema.safeParse({
        hospitalCode: "alnoor",
        username: "osman.ghani@example.com",
        password: "secret",
      }).success,
    ).toBe(false);
  });

  it("accepts a bare local username for existing accounts", () => {
    expect(loginUsernameSchema.parse("ahmadshah")).toBe("ahmadshah");
  });

  it("rejects an empty password", () => {
    expect(
      loginInputSchema.safeParse({ hospitalCode: "alnoor", username: "admin", password: "" })
        .success,
    ).toBe(false);
  });

  it("rejects malformed hospital codes", () => {
    expect(
      loginInputSchema.safeParse({
        hospitalCode: "al noor",
        username: "admin",
        password: "secret",
      }).success,
    ).toBe(false);
  });
});

describe("passwordChangeSchema", () => {
  it("requires at least 12 characters", () => {
    expect(
      passwordChangeSchema.safeParse({ password: "short", confirmPassword: "short" }).success,
    ).toBe(false);
  });

  it("requires matching passwords", () => {
    expect(
      passwordChangeSchema.safeParse({
        password: "correct horse battery",
        confirmPassword: "correct horse batteries",
      }).success,
    ).toBe(false);
  });

  it("accepts a long, matching password", () => {
    expect(
      passwordChangeSchema.safeParse({
        password: "correct horse battery",
        confirmPassword: "correct horse battery",
      }).success,
    ).toBe(true);
  });
});
