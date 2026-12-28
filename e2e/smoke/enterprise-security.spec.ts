import { expect, test } from "@playwright/test";

test.describe("Enterprise Security, Headers & Preload Smoke Tests", () => {
  test("responses include enterprise security headers", async ({ page }) => {
    const response = await page.goto("/login");
    expect(response).not.toBeNull();
    const headers = response!.headers();

    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("object-src 'none'");
  });

  test("login page emits no console errors and stores no PHI in localStorage", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/login");
    await expect(page.getByLabel("Hospital code")).toBeVisible();
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();

    const storageKeys = await page.evaluate(() => Object.keys(window.localStorage));
    for (const key of storageKeys) {
      expect(key).toBe("medicore-theme");
    }

    expect(consoleErrors).toEqual([]);
  });

  test("hospital code blur shows uniform verification message for unknown code", async ({
    page,
  }) => {
    await page.goto("/login");

    const codeInput = page.getByLabel("Hospital code");
    await codeInput.fill("nonexistent-hospital-xyz");
    await codeInput.blur();

    await expect(page.getByText("Hospital code could not be verified.")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("unauthenticated SPA and platform routes redirect to /login", async ({ page }) => {
    const routes = [
      "/app/dashboard",
      "/app/patients",
      "/app/hr",
      "/app/finance",
      "/platform",
    ];

    for (const route of routes) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("login form is keyboard-accessible with labelled controls", async ({ page }) => {
    await page.goto("/login");

    const codeInput = page.getByLabel("Hospital code");
    const usernameInput = page.getByLabel("Username");
    const passwordInput = page.getByLabel("Password");

    await codeInput.focus();
    await expect(codeInput).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(usernameInput).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(passwordInput).toBeFocused();
  });
});
