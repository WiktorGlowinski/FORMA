import { expect, test } from "@playwright/test";
import { hasAccount, MISSING_ACCOUNT_MESSAGE, storageStatePath } from "../helpers/accounts";
import { admin, SEED, userId } from "../helpers/db";

test.describe("Import konspektu z AI i zgoda na Gemini (coach)", () => {
  test.skip(true, "zgoda uśpiona na czas pilotażu — AI_CONSENT_REQUIRED=false");
  test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
  test.use({ storageState: storageStatePath("coach") });
  test.describe.configure({ mode: "serial" });

  let coachId = "";
  const sessionPlanUrl = `/trener/${SEED.trainingU10Past}/konspekt`;

  test.beforeAll(async () => {
    coachId = await userId("coach");
  });

  test.afterAll(async () => {
    if (!coachId) return;
    await admin()
      .from("profiles")
      .update({
        ai_consent_decision: null,
        ai_consent_version: null,
        ai_consent_at: null,
      })
      .eq("id", coachId);
  });

  test("bez zgody: elementy AI są wyłączone z linkiem do zgody w menu asystenta", async ({
    page,
  }) => {
    await admin()
      .from("profiles")
      .update({
        ai_consent_decision: "declined",
        ai_consent_version: 1,
        ai_consent_at: new Date().toISOString(),
      })
      .eq("id", coachId);

    await page.goto(sessionPlanUrl);
    await page.getByRole("button", { name: "Importuj konspekt" }).click();

    const dialog = page.getByRole("dialog", { name: "Importuj konspekt" });
    await expect(dialog).toBeVisible();

    const photoTab = dialog.getByRole("button", { name: "Zdjęcie lub skan" });
    await expect(photoTab).toBeVisible();
    await expect(photoTab).toBeDisabled();
    await expect(dialog.getByText(/Wymaga zgody na Gemini/i)).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Zmień zgodę w menu asystenta" })
    ).toBeVisible();

    await dialog
      .getByLabel("Tekst konspektu")
      .fill("CZĘŚĆ WSTĘPNA\nRozgrzewka E2E AI 10 min");
    await dialog.getByRole("button", { name: "Analizuj tekst" }).click();

    const organizeBtn = dialog.getByRole("button", { name: "Uporządkuj z AI" });
    await expect(organizeBtn).toBeVisible();
    await expect(organizeBtn).toBeDisabled();
    await expect(dialog.getByText(/Wymaga zgody na Gemini/i)).toBeVisible();
  });

  test("po akceptacji zgody błąd AI nie zmienia podglądu", async ({ page }) => {
    await page.goto(sessionPlanUrl);
    await page.getByRole("button", { name: "Importuj konspekt" }).click();

    const dialog = page.getByRole("dialog", { name: "Importuj konspekt" });
    await dialog
      .getByLabel("Tekst konspektu")
      .fill("CZĘŚĆ WSTĘPNA\nRozgrzewka E2E AI 10 min");
    await dialog.getByRole("button", { name: "Analizuj tekst" }).click();

    const exerciseName = dialog.getByLabel("Nazwa ćwiczenia").first();
    await expect(exerciseName).toHaveValue("Rozgrzewka E2E AI");

    // Otwórz zgodę z linku w podglądzie i zaakceptuj.
    await dialog.getByRole("button", { name: "Zmień zgodę w menu asystenta" }).click();
    const consentDialog = page.getByRole("dialog", { name: "Zgoda na Gemini" });
    await expect(consentDialog).toBeVisible();
    await consentDialog.getByRole("button", { name: "Akceptuję" }).click();
    await expect(consentDialog).toBeHidden();

    // Po akceptacji przycisk jest odblokowany; przy pustym GEMINI_API_KEY zwraca czytelny błąd.
    const organizeBtn = dialog.getByRole("button", { name: "Uporządkuj z AI" });
    await expect(organizeBtn).toBeEnabled();
    await organizeBtn.click();

    await expect(dialog.getByRole("alert")).toBeVisible();
    // Podgląd pozostaje bez zmian.
    await expect(exerciseName).toHaveValue("Rozgrzewka E2E AI");
  });
});
