import { expect, test } from "@playwright/test";
import { admin, SEED, userId } from "../helpers/db";
import {
  hasAccount,
  MISSING_ACCOUNT_MESSAGE,
  storageStatePath,
} from "../helpers/accounts";

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.describe.configure({ mode: "serial" });

const TEST_TRAININGS = [SEED.trainingU10Past, SEED.trainingU16Next];

async function clearTestPlans() {
  const { error } = await admin()
    .from("session_plans")
    .delete()
    .in("training_id", TEST_TRAININGS);
  if (error) throw new Error(`Czyszczenie konspektów E2E: ${error.message}`);
}

async function seedTestPlans() {
  const coachId = await userId("coach");
  const now = new Date().toISOString();

  const { error } = await admin()
    .from("session_plans")
    .insert([
      {
        club_id: SEED.clubA,
        training_id: SEED.trainingU10Past,
        team_id: SEED.teamU10,
        author_id: coachId,
        goal: "Doskonalenie podania wewnętrzną częścią stopy",
        equipment: "Piłki, stożki",
        status: "draft",
        ready_at: null,
      },
      {
        club_id: SEED.clubA,
        training_id: SEED.trainingU16Next,
        team_id: SEED.teamU16,
        author_id: coachId,
        goal: "Pressing wysoki po stracie piłki",
        equipment: "Piłki, znaczniki",
        status: "ready",
        ready_at: now,
      },
    ]);
  if (error) throw new Error(`Tworzenie konspektów E2E: ${error.message}`);
}

test.beforeEach(async () => {
  await clearTestPlans();
  await seedTestPlans();
});

test.afterAll(clearTestPlans);

test("trener widzi listę konspektów z przypisanymi treningami i nawiguje do edytora", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto("/trener");
    const navLink = page.getByRole("navigation", { name: "Panel trenera" }).getByRole("link", { name: "Konspekty" });
    await expect(navLink).toBeVisible();
    await navLink.click();

    await expect(page).toHaveURL(/\/trener\/konspekty$/);
    await expect(page.getByRole("heading", { name: /Konspekty \(/ })).toBeVisible();

    await expect(page.getByText("Doskonalenie podania wewnętrzną częścią stopy")).toBeVisible();
    await expect(page.getByText("Pressing wysoki po stracie piłki")).toBeVisible();

    const readyCard = page
      .getByRole("article")
      .filter({ hasText: "Pressing wysoki po stracie piłki" });
    await readyCard.getByRole("link", { name: "Otwórz konspekt" }).click();
    await expect(page).toHaveURL(new RegExp(`/trener/${SEED.trainingU16Next}/konspekt$`));
  } finally {
    await context.close();
  }
});

test("trener filtruje i sortuje konspekty", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto("/trener/konspekty");

    await page.getByLabel("Status konspektu").selectOption("ready");
    await expect(page.getByText("Pressing wysoki po stracie piłki")).toBeVisible();
    await expect(
      page.getByText("Doskonalenie podania wewnętrzną częścią stopy")
    ).not.toBeVisible();

    await page.getByRole("button", { name: "Wyczyść filtry" }).click();
    await expect(
      page.getByText("Doskonalenie podania wewnętrzną częścią stopy")
    ).toBeVisible();

    await page.getByLabel("Szukaj konspektu lub treningu").fill("podania");
    await expect(
      page.getByText("Doskonalenie podania wewnętrzną częścią stopy")
    ).toBeVisible();
    await expect(page.getByText("Pressing wysoki po stracie piłki")).not.toBeVisible();

    await page.getByLabel("Szukaj konspektu lub treningu").fill("brak-takiego-konspektu");
    await expect(
      page.getByText("Nie znaleziono konspektów pasujących do filtrów")
    ).toBeVisible();

    await page
      .getByRole("region", { name: "Filtrowanie i sortowanie konspektów" })
      .getByRole("button", { name: "Wyczyść filtry" })
      .click();
    await page.getByLabel("Sortowanie", { exact: true }).selectOption("date_asc");
    const cards = page.getByRole("article");
    await expect(cards.first()).toContainText("Doskonalenie podania wewnętrzną częścią stopy");

    await page.getByLabel("Sortowanie", { exact: true }).selectOption("status");
    await expect(cards.first()).toContainText("Pressing wysoki po stracie piłki");
  } finally {
    await context.close();
  }
});

test("trener z innego klubu nie widzi konspektów klubu A", async ({ browser }) => {
  test.skip(!hasAccount("foreign"), MISSING_ACCOUNT_MESSAGE);

  const context = await browser.newContext({
    storageState: storageStatePath("foreign"),
  });
  const page = await context.newPage();

  try {
    await page.goto("/trener/konspekty");
    await expect(page.getByText("Pressing wysoki po stracie piłki")).not.toBeVisible();
    await expect(
      page.getByText("Doskonalenie podania wewnętrzną częścią stopy")
    ).not.toBeVisible();
  } finally {
    await context.close();
  }
});
