import { test, expect, type Page } from "@playwright/test";

/** Demo szybkiej oceny (/demo): wymyślony skład U14, nic nie zapisuje się na serwerze. */

const progress = (page: Page) => page.getByText(/\d+ z 5 ocenionych/);
const currentPlayer = (page: Page) => page.getByRole("heading", { level: 2 }).first();

test.describe("Demo szybkiej oceny", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/demo");
    // Poczekaj na hydratację: bez tego pierwsze kliknięcie na wolniejszym (mobilnym) profilu
    // potrafi trafić w jeszcze nieaktywny przycisk z HTML-a serwera i zginąć.
    await page.waitForLoadState("networkidle");
    await expect(progress(page)).toHaveText("0 z 5 ocenionych");
  });

  test("ocena przechodzi do kolejnego zawodnika", async ({ page }) => {
    const first = await currentPlayer(page).innerText();

    await page.getByRole("button", { name: "Ocena: Powyżej (+)" }).click();

    await expect(progress(page)).toHaveText("1 z 5 ocenionych");
    await expect(currentPlayer(page)).not.toHaveText(first);
  });

  test("Cofnij wraca do poprzedniego zawodnika i pozwala poprawić ocenę", async ({ page }) => {
    const undo = page.getByRole("button", { name: "Cofnij" });
    await expect(undo).toBeDisabled();

    const first = await currentPlayer(page).innerText();
    await page.getByRole("button", { name: "Ocena: Słabiej (−)" }).click();
    await expect(undo).toBeEnabled();

    await undo.click();

    // Cofnięcie nie kasuje oceny — trener wraca, żeby ją poprawić.
    await expect(currentPlayer(page)).toHaveText(first);
    await expect(progress(page)).toHaveText("1 z 5 ocenionych");
    await expect(undo).toBeDisabled();

    // Poprawiona ocena nadpisuje poprzednią, licznik się nie zmienia.
    await page.getByRole("button", { name: "Ocena: Powyżej (+)" }).click();
    await expect(progress(page)).toHaveText("1 z 5 ocenionych");
    await expect(currentPlayer(page)).not.toHaveText(first);
  });

  test("nieobecność otwiera wybór powodu", async ({ page }) => {
    await page.getByRole("button", { name: "Nieobecność / Kontuzja (↓)" }).click();

    const dialog = page.getByRole("dialog", { name: "Status obecności" });
    await expect(dialog).toBeVisible();
    for (const reason of ["Nieusprawiedliwiona", "Usprawiedliwiona", "Choroba", "Kontuzja"]) {
      await expect(dialog.getByRole("button", { name: new RegExp(`^${reason}`) })).toBeVisible();
    }

    await dialog.getByRole("button", { name: /^Choroba/ }).click();

    await expect(dialog).toBeHidden();
    await expect(progress(page)).toHaveText("1 z 5 ocenionych");
  });

  test("można ocenić cały skład", async ({ page }) => {
    const scores = ["Ocena: Powyżej (+)", "Ocena: Typowo (0)", "Ocena: Słabiej (−)", "Ocena: Typowo (0)", "Ocena: Powyżej (+)"];

    for (const [index, name] of scores.entries()) {
      await page.getByRole("button", { name }).click();
      await expect(progress(page)).toHaveText(`${index + 1} z 5 ocenionych`);
    }
  });
});