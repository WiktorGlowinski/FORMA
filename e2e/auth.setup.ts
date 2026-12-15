import { test as setup, expect } from "@playwright/test";
import { ACCOUNTS, PASSWORD, hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE, type StaffRole } from "./helpers/accounts";

/**
 * Loguje każde konto testowe raz i zapisuje sesję (ciasteczka) do e2e/.auth/<rola>.json.
 * Testy w e2e/staff/ startują od razu zalogowane.
 */
for (const role of Object.keys(ACCOUNTS) as StaffRole[]) {
  setup(`logowanie: ${role}`, async ({ page }) => {
    setup.skip(!hasAccount(role), MISSING_ACCOUNT_MESSAGE);
    const account = ACCOUNTS[role];

    await page.goto("/login");
    await page.getByRole("textbox", { name: "Adres e-mail" }).fill(account.email);
    await page.getByRole("textbox", { name: "Hasło klubowe" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Przejdź do sztabu" }).click();

    await expect(page).toHaveURL(new RegExp(`${account.homePath}(\\?|$)`), { timeout: 20_000 });
    await page.context().storageState({ path: storageStatePath(role) });
  });
}
