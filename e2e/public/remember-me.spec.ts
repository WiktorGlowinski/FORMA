import { test, expect, type Page } from "@playwright/test";
import { ACCOUNTS, PASSWORD, hasAccount, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";

/**
 * „Zapamiętaj mnie na tym urządzeniu” i przekierowanie z /login.
 * Regresja: zalogowany użytkownik na /login widział formularz zamiast swojego panelu.
 */

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);

async function login(page: Page, remember: boolean) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Adres e-mail" }).fill(ACCOUNTS.coach.email);
  await page.getByRole("textbox", { name: "Hasło klubowe" }).fill(PASSWORD);
  await page.getByRole("checkbox", { name: /Zapamiętaj mnie/ }).setChecked(remember);
  await page.getByRole("button", { name: "Przejdź do sztabu" }).click();
  await expect(page).toHaveURL(/\/trener(\?|$)/, { timeout: 20_000 });
}

async function sessionCookies(page: Page) {
  const cookies = await page.context().cookies();
  return {
    remember: cookies.find((c) => c.name === "forma-remember-session"),
    auth: cookies.filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token")),
  };
}

test("bez zaznaczenia sesja kończy się z zamknięciem przeglądarki", async ({ page }) => {
  await login(page, false);
  const { remember, auth } = await sessionCookies(page);

  expect(remember?.value).toBe("0");
  expect(auth.length).toBeGreaterThan(0);
  for (const cookie of auth) expect(cookie.expires, cookie.name).toBe(-1); // ciasteczko sesyjne
});

test("z zaznaczeniem sesja przetrwa zamknięcie przeglądarki", async ({ page }) => {
  await login(page, true);
  const { remember, auth } = await sessionCookies(page);
  const inThirtyDays = Date.now() / 1000 + 30 * 24 * 60 * 60;

  expect(remember?.value).toBe("1");
  expect(auth.length).toBeGreaterThan(0);
  for (const cookie of auth) expect(cookie.expires, cookie.name).toBeGreaterThan(inThirtyDays);
});

test("zalogowany użytkownik na /login trafia do swojego panelu", async ({ page }) => {
  await login(page, false);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/trener(\?|$)/);
});
