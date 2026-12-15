import { test, expect } from "@playwright/test";

test.describe("Strona główna", () => {
  test("pokazuje główny przekaz i cztery statusy oceny", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Prowadź formę składu");

    const statuses = page.getByRole("region", { name: "Cztery statusy. Jeden wybór." });
    for (const status of ["Słabiej niż zwykle", "Typowy poziom", "Powyżej siebie", "Nieobecny"]) {
      await expect(statuses.getByRole("heading", { name: status, level: 3 })).toBeVisible();
    }
  });

  test("prowadzi do demo i do logowania", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("link", { name: "Wypróbuj demo" }).click();
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByRole("heading", { name: "Wypróbuj szybką ocenę", level: 1 })).toBeVisible();

    await page.goto("/");
    await page.getByRole("link", { name: "Panel sztabu" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("ma linki do dokumentów prawnych", async ({ page }) => {
    await page.goto("/");

    for (const [name, path] of [
      ["Polityka prywatności", "/polityka-prywatnosci"],
      ["Regulamin", "/regulamin"],
      ["RODO", "/rodo"],
    ] as const) {
      await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    }
  });
});
