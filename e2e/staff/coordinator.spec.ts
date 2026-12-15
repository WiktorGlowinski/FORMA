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

  test("nie wejdzie do panelu administratora", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin/);
  });
});
