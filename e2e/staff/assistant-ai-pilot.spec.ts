import { expect, test } from "@playwright/test";
import { hasAccount, MISSING_ACCOUNT_MESSAGE, storageStatePath } from "../helpers/accounts";
import { admin, signedIn, userId, SEED } from "../helpers/db";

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

  test("znajduje dostępnego zawodnika bez wywołania AI", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();
    await page
      .getByLabel("Polecenie dla asystenta")
      .fill("Pokaż zawodnika Adam Testowy");
    await page.getByRole("button", { name: "Wyślij polecenie" }).click();

    await expect(page.getByText("Znalazłem zawodnika Adam Testowy.", { exact: true })).toBeVisible();
    await expect(page.getByText("[AI_DRY_RUN]")).toHaveCount(0);
  });

  test("nie ujawnia zawodnika z innego klubu", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();
    await page
      .getByLabel("Polecenie dla asystenta")
      .fill("Pokaż zawodnika Obcy Zawodnik");
    await page.getByRole("button", { name: "Wyślij polecenie" }).click();

    await expect(
      page.getByText(/Nie znalazłem aktywnego zawodnika „Obcy Zawodnik”/)
    ).toBeVisible();
    await expect(page.getByText("[AI_DRY_RUN]")).toHaveCount(0);
  });

  test("wykonuje ścieżkę AI_DRY_RUN dla samego nazwiska z seeda", async ({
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
      .eq("current_team_id", SEED.teamU10)
      .limit(1)
      .single();
    if (playerError) throw playerError;

    const promptMarker = `E2E_PROMPT_${Date.now()}`;
    const requestStartedAt = new Date().toISOString();
    await page.goto("/admin");
    await page.getByRole("button", { name: "Otwórz Asystenta FORMA" }).click();
    await page
      .getByLabel("Polecenie dla asystenta")
      .fill(`Jak radzi sobie ${player.last_name} w ostatnich treningach? ${promptMarker}`);
    await page.getByRole("button", { name: "Wyślij polecenie" }).click();

    await expect(page.getByText("[AI_DRY_RUN]")).toBeVisible();

    const [regularUser, masterAdmin] = await Promise.all([
      signedIn("admin"),
      signedIn("master_admin"),
    ]);
    const [regularResult, masterResult] = await Promise.all([
      regularUser
        .from("app_events")
        .select("kind, source, message")
        .eq("source", "runAssistantAction")
        .eq("kind", "ai_call")
        .gte("created_at", requestStartedAt),
      masterAdmin
        .from("app_events")
        .select("kind, source, message")
        .eq("source", "runAssistantAction")
        .eq("kind", "ai_call")
        .gte("created_at", requestStartedAt)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);
    if (regularResult.error) throw regularResult.error;
    if (masterResult.error) throw masterResult.error;
    expect(regularResult.data ?? []).toHaveLength(0);
    expect(masterResult.data ?? []).not.toHaveLength(0);
    expect(JSON.stringify(masterResult.data)).not.toContain(promptMarker);
  });
});
