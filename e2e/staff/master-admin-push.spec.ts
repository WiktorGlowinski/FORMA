import { expect, test } from "@playwright/test";
import { admin, userId, SEED } from "../helpers/db";
import { hasAccount, MISSING_ACCOUNT_MESSAGE, storageStatePath } from "../helpers/accounts";

test.skip(!hasAccount("master_admin"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("master_admin") });
test.describe.configure({ mode: "serial" });

const endpoint = "https://push.example.test/forma-master-admin-announcement";
let coachId = "";
let originalLogIds = new Set<string>();

async function removeFixtures() {
  const { error: subscriptionError } = await admin()
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint);
  if (subscriptionError) throw subscriptionError;

  if (!coachId) return;
  const { data: logs, error: logsError } = await admin()
    .from("notification_log")
    .select("id")
    .eq("user_id", coachId)
    .eq("kind", "announcement");
  if (logsError) throw logsError;
  const newLogIds = (logs ?? [])
    .map((log) => log.id)
    .filter((id) => !originalLogIds.has(id));
  if (newLogIds.length > 0) {
    const { error } = await admin().from("notification_log").delete().in("id", newLogIds);
    if (error) throw error;
  }
}

test.beforeAll(async () => {
  coachId = await userId("coach");
  const { data: profile, error: profileError } = await admin()
    .from("profiles")
    .select("club_id")
    .eq("id", coachId)
    .single();
  if (profileError) throw profileError;
  if (profile.club_id !== SEED.clubA) throw new Error("Trener testowy nie należy do klubu A.");

  const { data: logs, error: logsError } = await admin()
    .from("notification_log")
    .select("id")
    .eq("user_id", coachId)
    .eq("kind", "announcement");
  if (logsError) throw logsError;
  originalLogIds = new Set((logs ?? []).map((log) => log.id));

  await removeFixtures();
  const { error } = await admin().from("push_subscriptions").insert({
    user_id: coachId,
    club_id: SEED.clubA,
    endpoint,
    p256dh: "e2e-public-key",
    auth: "e2e-auth",
    user_agent: "FORMA E2E",
  });
  if (error) throw error;
});

test.afterAll(removeFixtures);

test("master admin podgląda odbiorców i wysyła ogłoszenie w trybie testowym", async ({ page }) => {
  await page.goto("/master-admin?view=notifications");
  await page.getByLabel("Tytuł · maks. 60 znaków").fill("Komunikat testowy");
  await page.getByLabel("Treść · maks. 180 znaków").fill("Treść powiadomienia z testu E2E.");
  await page.getByLabel("Adres po kliknięciu").fill("/master-admin");
  await page.getByRole("combobox", { name: "Klub odbiorców" }).selectOption(SEED.clubA);
  await page.getByRole("combobox", { name: "Rola odbiorców" }).selectOption("coach");
  await page.getByRole("button", { name: "Podgląd odbiorców" }).click();

  const audience = page.getByRole("status").filter({ hasText: "Odbiorcy z aktywną subskrypcją" });
  await expect(audience).toContainText("urządzenia: ");
  await expect(audience).toContainText(/\d+/);

  await page.getByLabel("Adres po kliknięciu").fill("/\\external.example");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Wyślij", exact: true }).click();
  await expect(
    page.getByText(
      "Adres po kliknięciu musi być bezpieczną ścieżką aplikacji zaczynającą się od /.",
      { exact: true },
    ),
  ).toBeVisible();

  await page.getByLabel("Adres po kliknięciu").fill("/master-admin");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Wyślij", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Tryb testowy" })).toBeVisible();

  const { data: log, error } = await admin()
    .from("notification_log")
    .select("id")
    .eq("user_id", coachId)
    .eq("kind", "announcement")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  expect(log).not.toBeNull();
});

test("konfiguracja pokazuje brak bez ujawniania wartości", async ({ page }) => {
  await page.goto("/master-admin?view=overview");
  const secretRow = page.locator("li").filter({ hasText: "VAPID_PRIVATE_KEY" });
  await expect(secretRow).toHaveText(/^VAPID_PRIVATE_KEY\s*brak$/);
  await expect(secretRow.locator("span")).toHaveText(["VAPID_PRIVATE_KEY", "brak"]);
});
