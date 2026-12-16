import { test, expect } from "@playwright/test";
import { hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";

test.skip(!hasAccount("coordinator"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("coordinator") });

test.describe("Panel koordynatora", () => {
  test("otwiera się po zalogowaniu", async ({ page }) => {
    await page.goto("/koordynator");

    await expect(page).toHaveURL(/\/koordynator(\?|$)/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("umieszcza zgłoszenie i propozycję w menu na telefonie", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto("/koordynator");

    await page
      .locator('summary[aria-label="Otwórz menu panelu koordynatora"]')
      .click();
    await expect(
      page.getByRole("button", { name: "Zgłoś błąd" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Zaproponuj zmianę" }),
    ).toBeVisible();
  });

  test("nie wejdzie do panelu administratora", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin/);
  });
});
