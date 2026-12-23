import { test, expect } from "@playwright/test";
import { hasAccount, storageStatePath, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("coach") });

test.describe("Panel trenera", () => {
  test("otwiera się po zalogowaniu", async ({ page }) => {
    await page.goto("/trener");

    await expect(page).toHaveURL(/\/trener(\?|$)/);
    await expect(page.getByRole("navigation", { name: "Panel trenera" }).first()).toBeVisible();
  });

  test("ma dostęp do analizy i kartoteki zawodników", async ({ page }) => {
    for (const path of ["/trener/analiza", "/trener/zawodnicy"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`));
    }
  });

  test("filtruje kadrę po nazwie i wielu rocznikach bez zastosowania", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/trener/zawodnicy");

    const teamU10 = page.getByRole("heading", { name: "U10 Orły" });
    const teamU16 = page.getByRole("heading", { name: "U16 Sokoły" });
    const filterPanel = page.getByRole("region", { name: "Filtrowanie drużyn" });

    await expect(teamU10).toBeVisible();
    await expect(teamU16).toBeVisible();
    await page.getByRole("checkbox", { name: "U10" }).check();
    await expect(teamU10).toBeVisible();
    await expect(teamU16).toBeHidden();

    await page.getByRole("checkbox", { name: "U16" }).check();
    await expect(teamU10).toBeVisible();
    await expect(teamU16).toBeVisible();

    await page.getByRole("searchbox", { name: "Szukaj drużyny lub rocznika" }).fill("Sokoły");
    await expect(teamU10).toBeHidden();
    await expect(teamU16).toBeVisible();

    await page.getByRole("button", { name: "Wyczyść filtry" }).click();
    await expect(teamU10).toBeVisible();
    await expect(teamU16).toBeVisible();

    const panelDimensions = await filterPanel.evaluate((element) => ({
      width: element.clientWidth,
      scrollWidth: element.scrollWidth,
      left: element.getBoundingClientRect().left,
      right: element.getBoundingClientRect().right,
    }));
    expect(panelDimensions.scrollWidth).toBeLessThanOrEqual(panelDimensions.width);
    expect(panelDimensions.left).toBeGreaterThanOrEqual(0);
    expect(panelDimensions.right).toBeLessThanOrEqual(320);
  });

  test("umieszcza zgłoszenie i propozycję w menu na telefonie", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto("/trener");

    await expect(
      page.getByRole("button", { name: "Otwórz menu" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Otwórz menu" }).click();
    await expect(
      page.getByRole("button", { name: "Zgłoś błąd" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Zaproponuj zmianę" }),
    ).toBeVisible();
  });

  test("pokazuje podpowiedź instalacji pod nagłówkiem na telefonie", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.addInitScript(() => {
      localStorage.removeItem("forma-install-hint-dismissed-until");
      Object.defineProperty(navigator, "userAgent", {
        configurable: true,
        get: () =>
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      });
    });
    await page.goto("/trener");

    const header = page.locator("header.fixed");
    const installHint = page.locator(
      'aside[aria-label="Instalacja aplikacji FORMA"]',
    );
    await expect(installHint).toBeVisible();
    await expect(
      installHint.getByRole("button", { name: "Nie teraz" }),
    ).toBeInViewport();

    const [headerBox, hintBox] = await Promise.all([
      header.boundingBox(),
      installHint.boundingBox(),
    ]);
    expect(headerBox).not.toBeNull();
    expect(hintBox).not.toBeNull();
    if (!headerBox || !hintBox) return;
    expect(hintBox.y).toBeGreaterThanOrEqual(
      headerBox.y + headerBox.height,
    );
  });

  test("przycisk asystenta się przełącza i nie nachodzi na szynę dostępności", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto("/trener");

    const assistant = page.getByRole("button", {
      name: "Otwórz Asystenta FORMA",
    });
    const accessibility = page.getByRole("button", {
      name: "Ustawienia dostępności",
    });
    await expect(assistant).toBeVisible();
    const contrastRatios = await page.evaluate(() => {
      const root = document.documentElement;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas context is unavailable.");
      const canvasContext = context;

      function readColor(color: string) {
        const probe = document.createElement("span");
        probe.style.color = color;
        document.body.appendChild(probe);
        const resolvedColor = getComputedStyle(probe).color;
        probe.remove();
        canvasContext.fillStyle = resolvedColor;
        canvasContext.fillRect(0, 0, 1, 1);
        const [red, green, blue] = canvasContext.getImageData(0, 0, 1, 1).data;
        return [red, green, blue].map((channel) => channel / 255);
      }

      function luminance(color: number[]) {
        const [red, green, blue] = color.map((channel) =>
          channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      }

      function contrast(first: number[], second: number[]) {
        const [lighter, darker] = [luminance(first), luminance(second)].sort(
          (a, b) => b - a,
        );
        return (lighter + 0.05) / (darker + 0.05);
      }

      function readThemeContrast() {
        const foreground = readColor(
          getComputedStyle(root).getPropertyValue("--primary-foreground"),
        );
        const gradientColors = [
          readColor("var(--primary)"),
          readColor(
            "color-mix(in oklch, var(--primary) 68%, var(--pitch-deep))",
          ),
        ];
        return Math.min(
          ...gradientColors.map((background) => contrast(foreground, background)),
        );
      }

      root.classList.remove("darktheme");
      const light = readThemeContrast();
      root.classList.add("darktheme");
      const dark = readThemeContrast();
      root.classList.remove("darktheme");
      return { light, dark };
    });
    expect(contrastRatios.light).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatios.dark).toBeGreaterThanOrEqual(4.5);

    await accessibility.click();
    await expect(page.locator("#accessibility-controls")).toHaveAttribute(
      "data-state",
      "open",
    );

    const [assistantBox, accessibilityBox] = await Promise.all([
      assistant.boundingBox(),
      page.locator("#accessibility-controls").boundingBox(),
    ]);
    expect(assistantBox).not.toBeNull();
    expect(accessibilityBox).not.toBeNull();
    expect(
      assistantBox!.x + assistantBox!.width <= accessibilityBox!.x ||
        accessibilityBox!.x + accessibilityBox!.width <= assistantBox!.x ||
        assistantBox!.y + assistantBox!.height <= accessibilityBox!.y ||
        accessibilityBox!.y + accessibilityBox!.height <= assistantBox!.y,
    ).toBe(true);

    await assistant.click();
    await expect(
      page.getByRole("button", { name: "Zamknij Asystenta FORMA" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Zamknij Asystenta FORMA" }).click();
    await expect(assistant).toBeVisible();
  });

  test("nie wejdzie do panelu administratora", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/trener(\?|$)/);
  });

  test("nie wejdzie do panelu koordynatora", async ({ page }) => {
    await page.goto("/koordynator");
    await expect(page).toHaveURL(/\/trener(\?|$)/);
  });

  test("nie wejdzie do panelu Master Admin", async ({ page }) => {
    await page.goto("/master-admin");
    await expect(page).not.toHaveURL(/\/master-admin/);
  });
});
