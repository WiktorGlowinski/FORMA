import { test, expect, devices } from "@playwright/test";

test.describe("Strona główna", () => {
  test("pokazuje główny przekaz i cztery statusy oceny", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Prowadź formę składu");

    const statuses = page.getByRole("region", { name: "Cztery statusy. Jeden wybór." });
    for (const status of ["Słabiej niż zwykle", "Typowy poziom", "Powyżej siebie", "Nieobecny"]) {
      await expect(statuses.getByRole("heading", { name: status, level: 3 })).toBeVisible();
    }
  });

  test("prowadzi do demo i do logowania", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("link", { name: "Wypróbuj demo" }).click();
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByRole("heading", { name: "Wypróbuj szybką ocenę", level: 1 })).toBeVisible();

    await page.goto("/");
    await page.getByRole("link", { name: "Panel sztabu" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("ma linki do dokumentów prawnych", async ({ page }) => {
    await page.goto("/");

    for (const [name, path] of [
      ["Polityka prywatności", "/polityka-prywatnosci"],
      ["Regulamin", "/regulamin"],
      ["RODO", "/rodo"],
    ] as const) {
      await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    }
  });

  test("tłumaczy całą Formę: konspekty, ankietę i asystenta", async ({ page }) => {
    await page.goto("/");

    for (const heading of [
      "Wszystko, czego trener potrzebuje wokół jednego treningu.",
      "Konspekt, który nie zabiera wieczoru.",
      "Cztery pytania po treningu. Głos zawodnika obok oceny trenera.",
      "Zapytaj Formę, zamiast szukać w menu.",
      "Forma w kieszeni dresu.",
      "Dane zostają w klubie.",
      "Zobacz Formę w działaniu.",
    ]) {
      await expect(page.getByRole("heading", { name: heading, level: 2 })).toBeVisible();
    }
  });

  test("nawigacja prowadzi do sekcji konspektów i asystenta", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Sekcje strony" }).first();

    for (const [name, id] of [
      ["Konspekty", "konspekty"],
      ["Asystent", "asystent"],
    ] as const) {
      const link = nav.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", `#${id}`);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      await expect(page.locator(`#${id}`)).toBeInViewport();
    }
  });

  test("chip w hero przewija do sekcji ankiety", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("list", { name: "Co jest w Formie" }).getByRole("link", { name: "Ankiety po treningu" }).click();
    await expect(page).toHaveURL(/#ankieta$/);
    await expect(page.locator("#ankieta")).toBeInViewport();
  });
});

test.describe("Strona główna na telefonie", () => {
  // Projekt „mobile” obejmuje tylko wybrane pliki, więc emulujemy Pixel 7 tutaj (bez defaultBrowserType).
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("nie ma poziomego przewijania na Pixel 7", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
