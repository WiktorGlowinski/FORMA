import path from "node:path";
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
const sessionPlanUrl = `/trener/${TRAINING}/konspekt`;
const SCREENSHOT_DIR = process.env.E2E_MOBILE_SCREENSHOT_DIR ?? "";

const SAMPLE_IMPORT_TEXT = [
  "Część wstępna",
  "Rozgrzewka z piłkami 10 min",
  "Krótkie prowadzenie i podania w parach.",
  "",
  "Część główna",
  "Gra 4v4 na cztery bramki 20 min",
  "Szybkie przejście z obrony do ataku.",
  "",
  "Część końcowa",
  "Rozciąganie i podsumowanie 10 min",
].join("\n");

async function clearSessionPlan() {
  const { error } = await admin()
    .from("session_plans")
    .delete()
    .eq("training_id", TRAINING);
  if (error) throw new Error(`Czyszczenie konspektu E2E: ${error.message}`);
}

async function maybeScreenshot(page: import("@playwright/test").Page, fileName: string) {
  if (!SCREENSHOT_DIR) return;
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, fileName), fullPage: false });
}

test.beforeEach(clearSessionPlan);
test.afterAll(clearSessionPlan);

test("konspekt i okno importu mieszczą się na 390×844 bez przewijania poziomego i mają font >= 16px", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Brak poziomego przewijania na 390px.
    const editorOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(editorOverflow, "Poziomy scroll na stronie konspektu").toBe(true);

    // Dodajemy blok, żeby sprawdzić też jego pola.
    await page.getByRole("button", { name: "Dodaj pusty blok" }).first().click();

    const editorFontSizes = await page.evaluate(() => {
      const fields = Array.from(document.querySelectorAll("input, textarea"));
      return fields
        .filter((el) => {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            rect.height > 0 &&
            (el as HTMLInputElement).type !== "checkbox" &&
            (el as HTMLInputElement).type !== "file"
          );
        })
        .map((el) => ({
          name: el.getAttribute("aria-label") || el.tagName,
          fontSize: parseFloat(window.getComputedStyle(el).fontSize),
        }));
    });
    expect(editorFontSizes.length).toBeGreaterThan(0);
    for (const field of editorFontSizes) {
      expect(field.fontSize, `font-size pola ${field.name} w edytorze`).toBeGreaterThanOrEqual(16);
    }

    await maybeScreenshot(page, "editor-390x844.png");

    // Otwieramy okno biblioteki i robimy zrzut.
    await page.getByRole("button", { name: "Dodaj z biblioteki" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await maybeScreenshot(page, "library-390x844.png");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).not.toBeVisible();

    // Otwieramy okno importu przez menu Więcej.
    await page.getByRole("button", { name: "Więcej" }).click();
    await page.getByRole("menuitem", { name: "Importuj konspekt" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("Tekst konspektu").fill(SAMPLE_IMPORT_TEXT);
    await dialog.getByRole("button", { name: "Analizuj tekst" }).click();

    await expect(dialog.getByText("Zapisz jako szkic")).toBeVisible();

    const saveBtn = dialog.getByRole("button", { name: "Zapisz jako szkic" });
    const saveBox = await saveBtn.boundingBox();
    expect(saveBox).not.toBeNull();
    expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(844);

    const importOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(importOverflow, "Poziomy scroll w oknie importu").toBe(true);

    const importFontSizes = await dialog.evaluate((root) => {
      const fields = Array.from(root.querySelectorAll("input, textarea"));
      return fields
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            (el as HTMLInputElement).type !== "checkbox" &&
            (el as HTMLInputElement).type !== "file"
          );
        })
        .map((el) => ({
          name: el.getAttribute("aria-label") || el.tagName,
          fontSize: parseFloat(window.getComputedStyle(el).fontSize),
        }));
    });
    expect(importFontSizes.length).toBeGreaterThan(0);
    for (const field of importFontSizes) {
      expect(field.fontSize, `font-size pola ${field.name} w imporcie`).toBeGreaterThanOrEqual(16);
    }

    await maybeScreenshot(page, "import-preview-390x844.png");
    await page.keyboard.press("Escape");
  } finally {
    await context.close();
  }
});

test("okno szablonów zamyka się klawiszem Escape i zwraca fokus", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    const openBtn = page.getByRole("button", { name: "Wczytaj szablon" });
    await openBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(openBtn).toBeFocused();
  } finally {
    await context.close();
  }
});

test("edytor schematów w 844×390 ma boisko >= 280 px i obsługuje przeciąganie dotykiem", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await page.getByRole("button", { name: "Dodaj pusty blok" }).first().click();
    await page.getByRole("button", { name: /Otwórz edytor schematu/ }).first().click();

    const pitch = page.getByLabel("Boisko do rysowania schematu");
    await expect(pitch).toBeVisible();

    const pitchBox = await pitch.boundingBox();
    expect(pitchBox).not.toBeNull();
    expect(pitchBox!.height, "Wysokość boiska w 844×390").toBeGreaterThanOrEqual(280);

    // Dodajemy zawodnika na środku boiska.
    await page.getByRole("button", { name: "Zawodnik" }).click();
    const startX = pitchBox!.x + pitchBox!.width * 0.4;
    const startY = pitchBox!.y + pitchBox!.height * 0.5;
    await page.mouse.click(startX, startY);

    // Przełączamy na narzędzie zaznaczania.
    await page.getByRole("button", { name: "Zaznacz i przesuń" }).click();

    const getFirstElementTransform = async () =>
      pitch.evaluate((svg) => {
        const g = svg.querySelector("g[transform^='translate']");
        return g?.getAttribute("transform") ?? "";
      });

    const beforeTransform = await getFirstElementTransform();
    expect(beforeTransform).not.toBe("");

    const scrollBefore = await page.evaluate(() => window.scrollY);
    const endX = startX + 80;
    const endY = startY + 25;

    // Symulacja przeciągnięcia palcem (pointerType: 'touch').
    await page.evaluate(
      ({ sx, sy, ex, ey }) => {
        const target = document.elementFromPoint(sx, sy);
        if (!target) return;
        target.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            pointerType: "touch",
            clientX: sx,
            clientY: sy,
            isPrimary: true,
          })
        );
        target.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            pointerType: "touch",
            clientX: ex,
            clientY: ey,
            isPrimary: true,
          })
        );
        target.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            pointerType: "touch",
            clientX: ex,
            clientY: ey,
            isPrimary: true,
          })
        );
      },
      { sx: startX, sy: startY, ex: endX, ey: endY }
    );

    const afterTransform = await getFirstElementTransform();
    const scrollAfter = await page.evaluate(() => window.scrollY);

    expect(afterTransform).not.toBe(beforeTransform);
    expect(scrollAfter).toBe(scrollBefore);

    await maybeScreenshot(page, "drill-editor-844x390.png");
  } finally {
    await context.close();
  }
});
