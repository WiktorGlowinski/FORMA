import { test, expect } from "@playwright/test";

/**
 * Publiczna ankieta po treningu: /ankieta/<token>, gdzie token to jednorazowy UUID.
 * Token w złym formacie jest odrzucany przez serwer jeszcze przed zapytaniem do bazy
 * (SURVEY_TOKEN_PATTERN w app/actions/surveys.ts), więc ten test nie potrzebuje Supabase.
 */

test.describe("Ankieta z linku", () => {
  for (const token of ["to-nie-jest-token", "123", "00000000-0000-0000-0000-00000000000Z"]) {
    test(`odrzuca token w złym formacie: ${token}`, async ({ page }) => {
      await page.goto(`/ankieta/${token}`);

      await expect(page.getByRole("heading", { name: "Brak dostępu", level: 1 })).toBeVisible();
      await expect(page.getByText("Link do ankiety jest nieprawidłowy.")).toBeVisible();
      await expect(page.getByRole("button", { name: /Zatwierdź odpowiedź/ })).toHaveCount(0);
    });
  }
});
