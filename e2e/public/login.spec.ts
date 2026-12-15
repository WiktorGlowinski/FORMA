import { test, expect } from "@playwright/test";

test.describe("Logowanie", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
  });

  test("formularz ma pola z etykietami", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Wejście do bazy", level: 1 })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Adres e-mail" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Hasło klubowe" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /Zapamiętaj mnie/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Przejdź do sztabu" })).toBeEnabled();
  });

  test("puste pola nie wysyłają formularza", async ({ page }) => {
    await page.getByRole("button", { name: "Przejdź do sztabu" }).click();

    await expect(page).toHaveURL(/\/login$/);
    const emailIsValid = await page
      .getByRole("textbox", { name: "Adres e-mail" })
      .evaluate((input: HTMLInputElement) => input.checkValidity());
    expect(emailIsValid).toBe(false);
  });

  test("niepoprawny format e-maila jest odrzucany przez przeglądarkę", async ({ page }) => {
    await page.getByRole("textbox", { name: "Adres e-mail" }).fill("to-nie-jest-email");
    await page.getByRole("textbox", { name: "Hasło klubowe" }).fill("dowolne-haslo");
    await page.getByRole("button", { name: "Przejdź do sztabu" }).click();

    await expect(page).toHaveURL(/\/login$/);
  });

  test("ma przycisk przypomnienia hasła", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Nie pamiętam hasła" })).toBeVisible();
  });
});
