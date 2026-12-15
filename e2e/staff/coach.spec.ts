import { test, expect } from "@playwright/test";
import { hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("coach") });

test.describe("Panel trenera", () => {
  test("otwiera się po zalogowaniu", async ({ page }) => {
    await page.goto("/trener");

    await expect(page).toHaveURL(/\/trener(\?|$)/);
    await expect(page.getByRole("navigation", { name: "Panel trenera" }).first()).toBeVisible();
  });

  test("ma dostęp do analizy i kartoteki zawodników", async ({ page }) => {
    for (const path of ["/trener/analiza", "/trener/zawodnicy"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`));
    }
  });

  test("nie wejdzie do panelu administratora", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/trener(\?|$)/);
  });

  test("nie wejdzie do panelu koordynatora", async ({ page }) => {
    await page.goto("/koordynator");
    await expect(page).toHaveURL(/\/trener(\?|$)/);
  });

  test("nie wejdzie do panelu Master Admin", async ({ page }) => {
    await page.goto("/master-admin");
    await expect(page).not.toHaveURL(/\/master-admin/);
  });
});
