import { test, expect } from "@playwright/test";

/** Strefy sztabu bez zalogowania muszą przekierować na /login (proxy.ts). */

const PROTECTED_PATHS = ["/trener", "/trener/konspekty", "/trener/analiza", "/trener/zawodnicy", "/koordynator", "/admin", "/master-admin"];

test.describe("Ochrona stref sztabu", () => {
  for (const path of PROTECTED_PATHS) {
    test(`${path} bez logowania przekierowuje na /login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("heading", { name: "Wejście do bazy", level: 1 })).toBeVisible();
    });
  }
});

test.describe("Nagłówki bezpieczeństwa", () => {
  test("odpowiedzi mają CSP i blokadę osadzania w ramce", async ({ request }) => {
    const response = await request.get("/login");
    expect(response.ok()).toBeTruthy();

    const headers = response.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("object-src 'none'");
  });
});
