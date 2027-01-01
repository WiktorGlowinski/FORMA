import { expect, test } from "@playwright/test";
import { hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";
import { admin, userId } from "../helpers/db";

/**
 * Zgoda na Gemini w Asystencie FORMA:
 * - bez zgody pytania spoza komend i FAQ nie wywołują Gemini,
 * - pytanie „gdzie dodam trenera” jako club_admin bez zgody zwraca FAQ + przycisk do Sztabu,
 * - po akceptacji okno zgody nie pojawia się po przeładowaniu ani w drugiej karcie.
 *
 * Dla pełnego potwierdzenia braku wywołania zewnętrznego API uruchom serwer testowy z AI_DRY_RUN=1.
 */
test.describe("Zgoda na Gemini (club_admin)", () => {
  test.skip(true, "zgoda uśpiona na czas pilotażu — AI_CONSENT_REQUIRED=false");
  test.skip(!hasAccount("admin"), MISSING_ACCOUNT_MESSAGE);
  test.use({ storageState: storageStatePath("admin") });
  test.describe.configure({ mode: "serial" });

  let adminId = "";

  test.beforeAll(async () => {
    adminId = await userId("admin");
  });

  test.afterAll(async () => {
    if (!adminId) return;
    await admin()
      .from("profiles")
      .update({
        ai_consent_decision: null,
        ai_consent_version: null,
        ai_consent_at: null,
      })
      .eq("id", adminId);
  });

  test("bez zgody: FAQ z przyciskiem do Sztabu oraz brak wywołania Gemini", async ({ page }) => {
    await admin()
      .from("profiles")
      .update({
        ai_consent_decision: null,
        ai_consent_version: null,
        ai_consent_at: null,
      })
      .eq("id", adminId);

    await page.goto("/admin");
    await page.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();

    const dialog = page.getByRole("dialog", { name: "Zgoda na Gemini" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Nie, tylko podstawowe odpowiedzi" }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByText("Tryb podstawowy, bez AI")).toBeVisible();

    const input = page.getByLabel("Polecenie dla asystenta");
    const send = page.getByRole("button", { name: "Wyślij polecenie" });

    // 1. Pytanie z lokalnego FAQ roli club_admin -> odpowiedź + przycisk do Sztabu.
    await input.fill("gdzie dodam trenera");
    await send.click();
    await expect(page.getByText(/Dodaj szkoleniowca/i)).toBeVisible();
    const goToStaff = page.getByRole("link", { name: "Przejdź do: Sztab" });
    await expect(goToStaff).toBeVisible();
    await expect(goToStaff).toHaveAttribute("href", "/admin/sztab");

    // 2. Pytanie spoza komend i FAQ -> stała odpowiedź trybu bez AI (bez AI_DRY_RUN / Gemini).
    await input.fill("opowiedz mi żart o pingwinach na księżycu");
    await send.click();
    await expect(page.getByText(/Działam teraz w trybie podstawowym, bez AI/i)).toBeVisible();
    await expect(page.getByText("[AI_DRY_RUN]")).toHaveCount(0);
  });

  test("po akceptacji okno zgody nie pojawia się po przeładowaniu ani w drugiej karcie", async ({
    page,
    context,
  }) => {
    await page.goto("/admin");
    await page.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();

    await page.getByRole("button", { name: "Menu asystenta" }).click();
    await page.getByRole("menuitem", { name: "Zgoda na Gemini: wyłączona — zmień" }).click();

    const dialog = page.getByRole("dialog", { name: "Zgoda na Gemini" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Akceptuję" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Tryb podstawowy, bez AI")).toHaveCount(0);

    // Przeładowanie bieżącej karty.
    await page.reload();
    await expect(page.getByRole("dialog", { name: "Zgoda na Gemini" })).toHaveCount(0);
    await expect(page.getByText("Tryb podstawowy, bez AI")).toHaveCount(0);

    // Druga karta.
    const secondPage = await context.newPage();
    await secondPage.goto("/admin");
    await secondPage.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();
    await expect(secondPage.getByRole("dialog", { name: "Zgoda na Gemini" })).toHaveCount(0);
    await expect(secondPage.getByText("Tryb podstawowy, bez AI")).toHaveCount(0);
    await secondPage.close();
  });
});
