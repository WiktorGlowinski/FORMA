import { test, expect } from "@playwright/test";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

test("PWA manifest jest dostępny bez logowania", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();

  const rawManifest = await response.text();
  expect(rawManifest).not.toContain('"orientation":"portrait"');
  expect(rawManifest).not.toMatch(/"orientation"\s*:\s*"portrait"/);

  const manifest: unknown = JSON.parse(rawManifest);
  expect(isRecord(manifest)).toBeTruthy();
  if (!isRecord(manifest)) return;

  expect(manifest.name).toContain("FORMA");
  expect(manifest.start_url).toBe("/login");
  expect(manifest.display).toBe("standalone");
  expect(manifest.orientation).toBe("any");

  const icons = manifest.icons;
  expect(Array.isArray(icons)).toBeTruthy();
  if (!Array.isArray(icons)) return;

  const icon512 = icons.find((icon: unknown) =>
    isRecord(icon)
    && icon.sizes === "512x512"
    && icon.src === "/icons/icon-512.png"
  );
  expect(icon512).toBeDefined();

  for (const icon of icons) {
    if (!isRecord(icon) || typeof icon.src !== "string") continue;
    const iconResponse = await request.get(icon.src);
    expect(iconResponse.ok(), `Ikona ${icon.src}`).toBeTruthy();
  }
});

test("service worker jest dostępny bez logowania", async ({ request }) => {
  const response = await request.get("/sw.js");
  expect(response.ok()).toBeTruthy();
});
