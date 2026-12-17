import { expect, test } from "@playwright/test";

test.describe("Panel dostępności", () => {
  test("przenosi dostępność pod przycisk otwartego asystenta", async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto("/");

    const assistant = page.getByRole("button", {
      name: "Otwórz Asystenta FORMA",
    });
    const accessibility = page.getByRole("button", {
      name: "Ustawienia dostępności",
    });
    await assistant.click();
    const openAssistant = page.getByRole("button", {
      name: "Zamknij Asystenta FORMA",
    });
    await expect(openAssistant).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute(
      "data-assistant-open",
      "true",
    );

    const [assistantBox, accessibilityBox, panelBox] = await Promise.all([
      openAssistant.boundingBox(),
      accessibility.boundingBox(),
      page.getByRole("region", { name: "Asystent FORMA" }).boundingBox(),
    ]);
    expect(assistantBox).not.toBeNull();
    expect(accessibilityBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    expect(accessibilityBox!.y).toBeGreaterThanOrEqual(
      assistantBox!.y + assistantBox!.height,
    );
    expect(panelBox!.y + panelBox!.height).toBeLessThanOrEqual(assistantBox!.y);

    await page.setViewportSize({ width: 1280, height: 915 });
    const [desktopAssistantBox, desktopAccessibilityBox, desktopPanelBox] =
      await Promise.all([
        openAssistant.boundingBox(),
        accessibility.boundingBox(),
        page.getByRole("region", { name: "Asystent FORMA" }).boundingBox(),
      ]);
    expect(desktopAssistantBox).not.toBeNull();
    expect(desktopAccessibilityBox).not.toBeNull();
    expect(desktopPanelBox).not.toBeNull();
    expect(desktopAccessibilityBox!.y).toBeGreaterThanOrEqual(
      desktopAssistantBox!.y + desktopAssistantBox!.height,
    );
    expect(desktopPanelBox!.y + desktopPanelBox!.height).toBeLessThanOrEqual(
      desktopAssistantBox!.y,
    );
  });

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
    const optionPositions = await controls
      .locator(".a11y-control-option")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const { x, width } = button.getBoundingClientRect();
          return { x, width };
        }),
      );
    expect(optionPositions[1].x - optionPositions[0].x - optionPositions[0].width)
      .toBeGreaterThanOrEqual(12);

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

  test("utrzymuje przycisk dostępności w stałym miejscu podczas przewijania", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Ustawienia dostępności" });
    const initialY = (await trigger.boundingBox())?.y;
    expect(initialY).not.toBeUndefined();

    await page.evaluate(() => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });
    });
    await expect.poll(async () => (await trigger.boundingBox())?.y).toBe(initialY);

    await page.evaluate(() => {
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({
        top: Math.max(0, maxScroll - 200),
        behavior: "instant",
      });
    });
    await expect.poll(async () => (await trigger.boundingBox())?.y).toBe(initialY);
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
