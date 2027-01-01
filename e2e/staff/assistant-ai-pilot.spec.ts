import { expect, test } from "@playwright/test";
import { hasAccount, MISSING_ACCOUNT_MESSAGE, storageStatePath } from "../helpers/accounts";
import { admin, userId } from "../helpers/db";

test.describe("Asystent AI — pilotaż", () => {
  test.skip(!hasAccount("admin"), MISSING_ACCOUNT_MESSAGE);
  test.use({ storageState: storageStatePath("admin") });

  test("nie pokazuje okna ani pozycji zgody", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();

    await expect(page.getByRole("dialog", { name: "Zgoda na AI" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Menu asystenta" })).toHaveCount(0);
    await expect(page.getByText("Zgoda na AI", { exact: false })).toHaveCount(0);
  });

  test("wykonuje ścieżkę AI_DRY_RUN dla wiadomości z nazwiskiem zawodnika z seeda", async ({
    page,
  }) => {
    const adminId = await userId("admin");
    const { data: profile, error: profileError } = await admin()
      .from("profiles")
      .select("club_id")
      .eq("id", adminId)
      .single();
    if (profileError) throw profileError;
    if (!profile.club_id) throw new Error("Konto admina z seeda nie ma przypisanego klubu.");

    const { data: player, error: playerError } = await admin()
      .from("players")
      .select("first_name, last_name")
      .eq("club_id", profile.club_id)
      .eq("is_active", true)
      .limit(1)
      .single();
    if (playerError) throw playerError;

    await page.goto("/admin");
    await page.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();
    await page
      .getByLabel("Polecenie dla asystenta")
      .fill(`Co wiesz o zawodniku ${player.first_name} ${player.last_name}?`);
    await page.getByRole("button", { name: "Wyślij polecenie" }).click();

    await expect(page.getByText("[AI_DRY_RUN]")).toBeVisible();
  });
});
