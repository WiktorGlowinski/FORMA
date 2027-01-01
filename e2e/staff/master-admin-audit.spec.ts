import { expect, test } from "@playwright/test";
import { admin, userId } from "../helpers/db";
import { hasAccount, MISSING_ACCOUNT_MESSAGE, storageStatePath } from "../helpers/accounts";

test.skip(!hasAccount("master_admin"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("master_admin") });
test.describe.configure({ mode: "serial" });

const TEST_TABLE = "players";
const PAGE_ROWS = Array.from({ length: 51 }, (_, index) => ({
  id: `e1000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  record_id: `e2000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  test_sequence: index,
}));

async function removePageFixtures(): Promise<void> {
  const { error } = await admin()
    .from("audit_logs")
    .delete()
    .in("id", PAGE_ROWS.map((row) => row.id));
  if (error) throw new Error(`Czyszczenie stronicowania audytu: ${error.message}`);
}

test.beforeAll(async () => {
  await removePageFixtures();
  const masterId = await userId("master_admin");
  const { error } = await admin().from("audit_logs").insert(
    PAGE_ROWS.map((row) => ({
      id: row.id,
      club_id: null,
      user_id: masterId,
      table_name: TEST_TABLE,
      record_id: row.record_id,
      action: "INSERT",
      old_data: null,
      new_data: { test_sequence: row.test_sequence },
      changed_fields: ["test_sequence"],
      actor_role: "master_admin",
      created_at: new Date(Date.UTC(2026, 11, 1, 0, row.test_sequence)).toISOString(),
    })),
  );
  if (error) throw new Error(`Tworzenie wpisów stronicowania: ${error.message}`);
});

test.afterAll(removePageFixtures);

test("dziennik zwraca strony po 50 wpisów w kolejności kursora", async ({ page }) => {
  const masterId = await userId("master_admin");
  const query = `view=audit&tableName=${TEST_TABLE}&userId=${masterId}`;

  await page.goto(`/master-admin?${query}&sort=desc`);
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(50);
  await expect(page.getByText("ok. 51 wpisów")).toBeVisible();

  const newestFirst = await rows.first().locator("td").first().innerText();
  const newestLast = await rows.last().locator("td").first().innerText();
  expect(newestFirst.localeCompare(newestLast)).toBeGreaterThan(0);

  await page.getByRole("link", { name: /Następna strona/ }).click();
  await expect(page).toHaveURL(/cursor=/);
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator("td").first()).toContainText("01:00:00");

  await page.getByRole("link", { name: /Poprzednia strona/ }).click();
  await expect(rows).toHaveCount(50);

  await page.goto(`/master-admin?${query}&sort=asc`);
  await expect(rows).toHaveCount(50);
  const oldestFirst = await rows.first().locator("td").first().innerText();
  const oldestLast = await rows.last().locator("td").first().innerText();
  expect(oldestFirst.localeCompare(oldestLast)).toBeLessThan(0);
});

test("konto club_admin nie otworzy widoku stronicowanego audytu", async ({ browser }) => {
  test.skip(!hasAccount("admin"), MISSING_ACCOUNT_MESSAGE);
  const context = await browser.newContext({ storageState: storageStatePath("admin") });
  const page = await context.newPage();
  try {
    await page.goto("/master-admin?view=audit");
    await expect(page).not.toHaveURL(/\/master-admin/);
  } finally {
    await context.close();
  }
});
