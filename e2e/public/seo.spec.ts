import { test, expect } from "@playwright/test";
import {
  ACCOUNTS,
  hasAccount,
  MISSING_ACCOUNT_MESSAGE,
  PASSWORD,
} from "../helpers/accounts";

const publicPaths = [
  "/",
  "/jak-dziala",
  "/demo",
  "/kontakt",
  "/regulamin",
  "/polityka-prywatnosci",
  "/rodo",
];

const disallowedPaths = [
  "/admin",
  "/trener",
  "/koordynator",
  "/master-admin",
  "/ankieta",
  "/survey",
  "/api",
  "/reset-hasla",
  "/ustaw-haslo",
];

test("robots.txt i sitemap.xml są dostępne bez logowania", async ({ request }) => {
  const [robotsResponse, sitemapResponse] = await Promise.all([
    request.get("/robots.txt"),
    request.get("/sitemap.xml"),
  ]);

  expect(robotsResponse.status()).toBe(200);
  expect(sitemapResponse.status()).toBe(200);

  const robots = await robotsResponse.text();
  expect(robots).toContain("Sitemap:");
  for (const path of disallowedPaths) {
    expect(robots).toContain(`Disallow: ${path}`);
  }

  const sitemap = await sitemapResponse.text();
  for (const path of publicPaths) {
    expect(sitemap).toContain(path);
  }
});

test("publiczne strony mają unikalne tytuły, opisy i adresy kanoniczne", async ({
  page,
}) => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();

  for (const path of publicPaths) {
    await page.goto(path);
    const title = await page.title();
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");

    expect(title).not.toBe("");
    expect(description).toBeTruthy();
    expect(canonical).toContain(path === "/" ? "/" : path);
    titles.add(title);
    if (description) descriptions.add(description);
  }

  expect(titles.size).toBe(publicPaths.length);
  expect(descriptions.size).toBe(publicPaths.length);
});

test("strona główna ma metadane do udostępniania i dane strukturalne", async ({
  page,
  request,
}) => {
  await page.goto("/");

  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    /FORMA/,
  );
  const imageUrl = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(imageUrl).toBeTruthy();
  if (imageUrl) {
    const imageResponse = await request.get(imageUrl);
    expect(imageResponse.status()).toBe(200);
  }

  const structuredData = await page.locator('script[type="application/ld+json"]').textContent();
  expect(structuredData).toContain('"@type":"SoftwareApplication"');
  expect(structuredData).toContain('"applicationCategory":"SportsApplication"');
  expect(structuredData).toContain('"featureList":["Konspekty"');

  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /konspekty/);
});

test("link ankiety nie pozwala indeksować strony", async ({ page }) => {
  await page.goto("/ankieta/seo-test-token");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex.*nofollow/,
  );
});

test.describe("panel trenera", () => {
  test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);

  test("ma dyrektywę noindex", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("textbox", { name: "Adres e-mail" }).fill(ACCOUNTS.coach.email);
    await page.getByRole("textbox", { name: "Hasło klubowe" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Przejdź do sztabu" }).click();
    await expect(page).toHaveURL(/\/trener(\?|$)/, { timeout: 20_000 });

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex.*nofollow/,
    );
  });
});
