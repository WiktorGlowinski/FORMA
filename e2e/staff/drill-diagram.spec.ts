import { expect, test } from "@playwright/test";
import { admin, SEED } from "../helpers/db";
import {
  hasAccount,
  MISSING_ACCOUNT_MESSAGE,
  storageStatePath,
} from "../helpers/accounts";

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.describe.configure({ mode: "serial" });

const TRAINING = SEED.trainingU10Past;
const SESSION_PLAN_URL = `/trener/${TRAINING}/konspekt`;
const PRINT_URL = `/trener/${TRAINING}/konspekt/druk?uklad=forma`;
const LIB_EXERCISE_TITLE = "E2E schemat z biblioteki";

async function cleanup() {
  await admin().from("session_plans").delete().eq("training_id", TRAINING);
  await admin()
    .from("exercises")
    .delete()
    .eq("club_id", SEED.clubA)
    .eq("title", LIB_EXERCISE_TITLE);
}

test.beforeEach(cleanup);
test.afterAll(cleanup);

test("trener rysuje schemat z 4 elementami, zapisuje, widzi po przeładowaniu i w druku", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    await page.goto(SESSION_PLAN_URL);
    await page.getByRole("button", { name: "Dodaj pusty blok" }).first().click();
    await page.getByLabel("Nazwa ćwiczenia").first().fill("Blok ze schematem");
    await page.getByRole("button", { name: "Opis, organizacja i wskazówki" }).first().click();

    await page.getByRole("button", { name: "Narysuj schemat" }).click();
    const dialog = page.getByRole("dialog", { name: "Edytor schematu ćwiczenia" });
    await expect(dialog).toBeVisible();

    const pitch = dialog.getByLabel("Boisko do rysowania schematu");
    const box = await pitch.boundingBox();
    expect(box).not.toBeNull();
    const clickAt = async (rx: number, ry: number) => {
      await page.mouse.click(box!.x + box!.width * rx, box!.y + box!.height * ry);
    };

    // 2 zawodników
    await dialog.getByRole("button", { name: "Zawodnik" }).click();
    await clickAt(0.25, 0.5);
    await clickAt(0.7, 0.5);

    // stożek
    await dialog.getByRole("button", { name: "Stożek" }).click();
    await clickAt(0.5, 0.65);

    // strzałka podania
    await dialog.getByRole("button", { name: "Strzałka" }).click();
    await clickAt(0.25, 0.5);
    await clickAt(0.7, 0.5);
    await dialog.getByRole("button", { name: "Gotowe" }).click();

    await expect(pitch.locator("[data-diagram-element]")).toHaveCount(4);

    await dialog.getByRole("button", { name: "Zapisz schemat" }).click();
    await expect(dialog).not.toBeVisible({ timeout: 15_000 });

    // Czekaj aż autozapis zapisze diagram i image_path do bazy
    await expect
      .poll(
        async () => {
          const { data: plan } = await admin()
            .from("session_plans")
            .select("id")
            .eq("training_id", TRAINING)
            .maybeSingle();
          if (!plan) return null;
          const { data: block } = await admin()
            .from("session_plan_blocks")
            .select("image_path, diagram")
            .eq("plan_id", plan.id)
            .maybeSingle();
          if (!block?.image_path || !block.diagram) return null;
          const diagram = block.diagram as { elements?: unknown[] };
          return diagram.elements?.length ?? 0;
        },
        { timeout: 15_000 }
      )
      .toBe(4);

    // Po przeładowaniu grafika i "Edytuj schemat" z 4 elementami
    await page.reload();
    await expect(page.getByRole("img", { name: "Podgląd grafiki ćwiczenia" })).toBeVisible();
    await page.getByRole("button", { name: "Edytuj schemat" }).click();
    await expect(
      page.getByRole("dialog", { name: "Edytor schematu ćwiczenia" }).locator("[data-diagram-element]")
    ).toHaveCount(4);
    await page.getByRole("button", { name: "Zamknij edytor schematu" }).click();

    // Strona druku zawiera grafikę bloku
    await page.goto(PRINT_URL);
    await expect(page.getByText("Blok ze schematem")).toBeVisible();
    await expect(page.locator("img[alt*='Blok ze schematem']")).toBeVisible();
  } finally {
    await context.close();
  }
});

test("Dodaj z biblioteki przenosi schemat ćwiczenia", async ({ browser }) => {
  const seedDiagram = {
    version: 1,
    pitch: "half",
    elements: [
      { id: "p1", type: "player", team: "a", label: "9", x: 300, y: 400, rotation: 0, scale: 1 },
      { id: "c1", type: "cone", x: 500, y: 400, rotation: 0, scale: 1 },
    ],
  };

  const { error: insertError } = await admin().from("exercises").insert({
    club_id: SEED.clubA,
    title: LIB_EXERCISE_TITLE,
    visibility: "club",
    default_duration_min: 10,
    diagram: seedDiagram,
  });
  expect(insertError).toBeNull();

  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    await page.goto(SESSION_PLAN_URL);
    await page.getByRole("button", { name: "Dodaj z biblioteki" }).first().click();
    const exerciseCard = page.locator("article, div, li").filter({ hasText: LIB_EXERCISE_TITLE }).last();
    await expect(exerciseCard).toBeVisible();
    await page
      .getByRole("button", { name: "Wybierz" })
      .first()
      .waitFor({ state: "visible" });

    // Znajdź kartę z konkretnym tytułem i kliknij jej "Wybierz"
    await page
      .getByRole("heading", { name: LIB_EXERCISE_TITLE })
      .locator("..")
      .locator("..")
      .getByRole("button", { name: "Wybierz" })
      .click();

    await expect(page.getByLabel("Nazwa ćwiczenia").first()).toHaveValue(LIB_EXERCISE_TITLE);
    await expect(page.getByRole("button", { name: "Edytuj schemat" })).toBeVisible();

    await page.getByRole("button", { name: "Edytuj schemat" }).click();
    await expect(
      page.getByRole("dialog", { name: "Edytor schematu ćwiczenia" }).locator("[data-diagram-element]")
    ).toHaveCount(2);
  } finally {
    await context.close();
  }
});
