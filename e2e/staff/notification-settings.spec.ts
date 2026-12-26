import { test, expect } from "@playwright/test";
import { hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";
import { admin, userId } from "../helpers/db";

test.describe("Ustawienia powiadomień — trener", () => {
  test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
  test.use({ storageState: storageStatePath("coach") });

  test.afterAll(async () => {
    const coachId = await userId("coach");
    const { error } = await admin()
      .from("notification_preferences")
      .delete()
      .eq("user_id", coachId);
    if (error) throw new Error(`Czyszczenie preferencji trenera: ${error.message}`);
  });

  test("menu ma Ustawienia powiadomień bez Wyślij testowe i pokazuje przełączniki trenera", async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto("/trener");

    await page.getByRole("button", { name: "Otwórz menu" }).click();
    await expect(page.getByRole("button", { name: "Wyślij testowe" })).toHaveCount(0);

    const settingsButton = page.getByRole("button", { name: "Ustawienia powiadomień" });
    await expect(settingsButton).toBeVisible();
    await settingsButton.click();

    const dialog = page.getByRole("dialog", { name: "Ustawienia powiadomień" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Nadchodzący trening" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Ocena po treningu" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Zaległa ocena z wczoraj" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Konspekt na jutro" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Niewysłane ankiety" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Niska frekwencja ankiet" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Sygnały zawodników" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Podsumowanie dnia" })).toHaveCount(0);
    await expect(dialog.getByRole("switch", { name: "Podsumowanie tygodnia" })).toHaveCount(0);
  });

  test("wyłączenie Ocena po treningu zapisuje się po przeładowaniu", async ({ page }) => {
    const coachId = await userId("coach");
    await admin().from("notification_preferences").delete().eq("user_id", coachId);

    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto("/trener");

    await page.getByRole("button", { name: "Otwórz menu" }).click();
    await page.getByRole("button", { name: "Ustawienia powiadomień" }).click();

    const dialog = page.getByRole("dialog", { name: "Ustawienia powiadomień" });
    const evaluateSwitch = dialog.getByRole("switch", { name: "Ocena po treningu" });
    await expect(evaluateSwitch).toBeEnabled();
    await expect(evaluateSwitch).toHaveAttribute("aria-checked", "true");

    await evaluateSwitch.click();
    await expect(evaluateSwitch).toHaveAttribute("aria-checked", "false");

    await expect.poll(async () => {
      const { data } = await admin()
        .from("notification_preferences")
        .select("evaluate_reminder")
        .eq("user_id", coachId)
        .maybeSingle();
      return data?.evaluate_reminder;
    }).toBe(false);

    await page.reload();
    await page.getByRole("button", { name: "Otwórz menu" }).click();
    await page.getByRole("button", { name: "Ustawienia powiadomień" }).click();

    const reloadedDialog = page.getByRole("dialog", { name: "Ustawienia powiadomień" });
    await expect(reloadedDialog.getByRole("switch", { name: "Ocena po treningu" })).toHaveAttribute("aria-checked", "false");
  });
});

test.describe("Ustawienia powiadomień — koordynator", () => {
  test.skip(!hasAccount("coordinator"), MISSING_ACCOUNT_MESSAGE);
  test.use({ storageState: storageStatePath("coordinator") });

  test("pokazuje tylko przełączniki koordynatora", async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto("/koordynator");

    await page.locator('summary[aria-label="Otwórz menu panelu koordynatora"]').click();
    await expect(page.getByRole("button", { name: "Wyślij testowe" })).toHaveCount(0);

    const settingsButton = page.getByRole("button", { name: "Ustawienia powiadomień" });
    await expect(settingsButton).toBeVisible();
    await settingsButton.click();

    const dialog = page.getByRole("dialog", { name: "Ustawienia powiadomień" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Podsumowanie dnia" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Nieocenione treningi" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Brakujące konspekty" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Nowe sygnały" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Podsumowanie tygodnia" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Podsumowanie tygodnia" })).toHaveAttribute("aria-checked", "false");
    await expect(dialog.getByRole("switch", { name: "Ocena po treningu" })).toHaveCount(0);
    await expect(dialog.getByRole("switch", { name: "Konspekt na jutro" })).toHaveCount(0);
  });
});
