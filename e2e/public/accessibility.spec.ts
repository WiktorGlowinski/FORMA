import { expect, test } from "@playwright/test";

test.describe("Panel dostępności", () => {
  test("otwiera opcje, a zamknięta szyna nie przyjmuje fokusu", async ({ page }) => {
    await page.goto("/");

    const trigger = page.getByRole("button", { name: "Ustawienia dostępności" });
    const controls = page.locator("#accessibility-controls");
    await trigger.focus();
    await page.keyboard.press("Tab");
    expect(
      await controls.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(false);

    await trigger.click();
    await expect(controls).toHaveAttribute("data-state", "open");
    await expect(
      page.getByRole("button", { name: "Włącz ciemny motyw" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Powiększenie tekstu" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Korekcja widzenia barw" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Korekcja widzenia barw" }).click();
    await expect(
      page.getByRole("group", { name: "Tryby korekcji widzenia barw" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Wysoki kontrast" }).click();
    await expect(
      page.getByRole("button", { name: "Wysoki kontrast" }),
    ).toHaveAttribute("aria-pressed", "true");

    await trigger.click();
    await expect(controls).toHaveAttribute("data-state", "closed");
    await expect(controls).toHaveAttribute("aria-hidden", "true");
    await expect(controls).toHaveAttribute("inert", "");
  });

  test("Escape zamyka podpanel, a następnie szynę i przywraca fokus", async ({
    page,
  }) => {
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Ustawienia dostępności" });
    const zoomButton = page.getByRole("button", { name: "Powiększenie tekstu" });

    await trigger.click();
    await zoomButton.click();
    const slider = page.locator("#accessibility-zoom");
    await expect(slider).toBeVisible();
    await slider.focus();
    await page.keyboard.press("Escape");

    await expect(page.locator("#accessibility-zoom-slider")).toHaveAttribute(
      "inert",
      "",
    );
    await expect(zoomButton).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");

    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  });

  test("przełączenie motywu zachowuje się po przeładowaniu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Ustawienia dostępności" }).click();
    await page.getByRole("button", { name: "Włącz ciemny motyw" }).click();
    await expect(page.locator("html")).toHaveClass(/darktheme/);

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/darktheme/);
  });

  test("powiększa tekst do 1.6x bez zmiany rozmiaru wyzwalacza", async ({
    page,
  }) => {
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Ustawienia dostępności" });
    await trigger.click();
    await page.getByRole("button", { name: "Powiększenie tekstu" }).click();

    const slider = page.getByRole("slider", { name: "Powiększenie" });
    await slider.focus();
    await page.keyboard.press("End");
    await expect(page.locator("html")).toHaveAttribute("data-zoom-level", "1.6");
    expect((await trigger.boundingBox())?.height).toBe(48);
  });

  test("przenosi widget na górę przy końcu strony i z powrotem po przewinięciu", async ({
    page,
  }) => {
    await page.goto("/");
    const dock = page.locator(".a11y-dock");
    await page.evaluate(() => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });
    });

    await expect(dock).toHaveAttribute("data-dock", "top");
    await expect
      .poll(async () => (await dock.boundingBox())?.y ?? Number.POSITIVE_INFINITY)
      .toBeLessThan(200);

    await page.evaluate(() => {
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({
        top: Math.max(0, maxScroll - 200),
        behavior: "instant",
      });
    });
    await expect(dock).toHaveAttribute("data-dock", "bottom");
  });

  test("strona główna i logowanie nie przewijają się poziomo przy 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });

    for (const path of ["/", "/login"]) {
      await page.goto(path);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
  });
});
