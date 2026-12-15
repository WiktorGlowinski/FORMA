import { test, expect } from "@playwright/test";
import { hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE, SEED } from "../helpers/accounts";

/** Trener z innego klubu nie może zobaczyć niczego z Akademii Testowej. */
test.skip(!hasAccount("foreign"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("foreign") });

test.describe("Izolacja klubów", () => {
  test("lista zawodników nie zawiera zawodników innego klubu", async ({ page }) => {
    await page.goto("/trener/zawodnicy");
    await expect(page).toHaveURL(/\/trener\/zawodnicy/);
    await expect(page.getByText("Testowy")).toHaveCount(0);
    await expect(page.getByText("Starszy")).toHaveCount(0);
  });

  test("trening innego klubu po bezpośrednim adresie nie pokazuje danych", async ({ page }) => {
    await page.goto(`/trener/${SEED.trainingU10Past}`);
    await expect(page.getByText("Prowadzenie piłki")).toHaveCount(0);
    await expect(page.getByText("Adam")).toHaveCount(0);
  });
});
