import { expect, test } from "@playwright/test";

test.describe("Health endpoint smoke tests", () => {
  test("health endpoint reports reachable database in Chromium", async ({ page }) => {
    const response = await page.goto("/api/health");

    expect(response).not.toBeNull();
    expect(response?.status()).toBe(200);
    expect(response?.headers()["cache-control"]).toContain("no-store");

    const bodyText = await page.locator("body").innerText();
    const payload = JSON.parse(bodyText);

    expect(payload.status).toBe("ok");
    expect(payload.database).toBe("reachable");
    expect(typeof payload.timestamp).toBe("string");
  });
});
