import { test, expect } from "@playwright/test";
import { storageStatePath, hasAccount, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";
import { admin, resetTraining, userId, SEED } from "../helpers/db";

/** Ocenianie zawodników na ekranie treningu (/trener/<id>). */

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.describe.configure({ mode: "serial" });

test.describe("Trener prowadzący", () => {
  test.use({ storageState: storageStatePath("coach") });
  const TRAINING = SEED.trainingU16Next;

  test.beforeAll(() => resetTraining(TRAINING));

  test("ocena zapisuje się w bazie, nie tylko w pamięci przeglądarki", async ({ page }) => {
    await page.goto(`/trener/${TRAINING}`);
    await expect(page.getByText("0 z 3 ocenionych")).toBeVisible();

    await page.getByRole("button", { name: "Ocena: Powyżej (+)" }).click();
    await expect(page.getByText("1 z 3 ocenionych")).toBeVisible();

    // Sprawdzamy bazę, bo ekran pokazuje też ocenę z lokalnej kolejki offline.
    const lead = await userId("coach");
    await expect
      .poll(async () => {
        const { data } = await admin()
          .from("evaluations")
          .select("score, evaluator_id, is_present")
          .eq("training_id", TRAINING);
        return data ?? [];
      }, { timeout: 10_000 })
      .toEqual([{ score: "+", evaluator_id: lead, is_present: true }]);
  });

  test("po ponownym otwarciu w nowej przeglądarce ocena nadal jest", async ({ browser }) => {
    // Nowy kontekst = pusty localStorage, więc stan musi przyjść z serwera.
    const context = await browser.newContext({ storageState: storageStatePath("coach") });
    const page = await context.newPage();
    await page.goto(`/trener/${TRAINING}`);
    await expect(page.getByText("1 z 3 ocenionych")).toBeVisible();
    await context.close();
  });
});

for (const role of ["coordinator", "coach2"] as const) {
  const who = role === "coordinator" ? "Koordynator" : "Drugi trener";

  test.describe(`${who} na treningu prowadzonym przez kogoś innego`, () => {
    test.use({ storageState: storageStatePath(role) });

    test("widzi tryb podglądu i nie może oceniać", async ({ page }) => {
      await page.goto(`/trener/${SEED.trainingU10Today}`);

      await expect(page.getByText("Tylko odczyt")).toBeVisible();
      for (const name of ["Ocena: Słabiej (-)", "Ocena: Typowo (0)", "Ocena: Powyżej (+)"]) {
        await expect(page.getByRole("button", { name })).toBeDisabled();
      }
    });
  });
}
