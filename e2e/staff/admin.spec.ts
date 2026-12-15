import { test, expect } from "@playwright/test";
import { hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";

test.skip(!hasAccount("admin"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("admin") });

test.describe("Panel administratora klubu", () => {
  test("otwiera się po zalogowaniu i pokazuje nazwę klubu", async ({ page }) => {
    await page.goto("/admin");

    await expect(page).toHaveURL(/\/admin(\?|$)/);
    await expect(page.getByRole("heading", { level: 1 })).not.toBeEmpty();
  });

  test("ma dostęp do panelu koordynatora", async ({ page }) => {
    await page.goto("/koordynator");
    await expect(page).toHaveURL(/\/koordynator(\?|$)/);
  });

  test("nie wejdzie do panelu Master Admin", async ({ page }) => {
    await page.goto("/master-admin");
    await expect(page).not.toHaveURL(/\/master-admin/);
  });
});
