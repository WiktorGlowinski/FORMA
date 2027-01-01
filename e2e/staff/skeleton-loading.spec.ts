import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  hasAccount,
  MISSING_ACCOUNT_MESSAGE,
  storageStatePath,
} from "../helpers/accounts";

async function verifySkeletonNavigation({
  page,
  sourcePath,
  destinationPath,
  screenshotName,
}: {
  page: Page;
  sourcePath: string;
  destinationPath: string;
  screenshotName: string;
}, testInfo: TestInfo) {
  let rscIntercepted = false;
  let releaseResponse: (() => void) | undefined;
  const intercepted = new Promise<void>((resolve) => {
    page.route("**/*", async (route) => {
      const request = route.request();
      const headers = await request.allHeaders();
      const requestUrl = new URL(request.url());

      if (requestUrl.pathname === destinationPath && headers.rsc === "1") {
        rscIntercepted = true;
        resolve();
        await new Promise<void>((continueRequest) => {
          releaseResponse = continueRequest;
        });
      }

      await route.continue();
    });
  });

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(sourcePath);
    await page.locator(`a[href="${destinationPath}"]`).click();

    await expect.poll(() => rscIntercepted, { timeout: 15_000 }).toBe(true);
    await intercepted;

    const loadingRegion = page.locator('[role="status"][aria-busy="true"]');
    await expect(loadingRegion.first()).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`${screenshotName}-390.png`),
      fullPage: true,
    });

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: testInfo.outputPath(`${screenshotName}-1440.png`),
      fullPage: true,
    });

    releaseResponse?.();
    releaseResponse = undefined;
    await expect(loadingRegion).toHaveCount(0);
  } finally {
    releaseResponse?.();
    await page.unroute("**/*");
  }
}

test("szkielet listy konspektów trenera ma status dostępności i mieści się na telefonie", async ({
  browser,
}, testInfo) => {
  test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await verifySkeletonNavigation(
      {
        page,
        sourcePath: "/trener",
        destinationPath: "/trener/konspekty",
        screenshotName: "trener-konspekty",
      },
      testInfo,
    );
  } finally {
    await context.close();
  }
});

test("szkielet kartoteki administratora ma status dostępności i mieści się na telefonie", async ({
  browser,
}, testInfo) => {
  test.skip(!hasAccount("admin"), MISSING_ACCOUNT_MESSAGE);
  const context = await browser.newContext({
    storageState: storageStatePath("admin"),
  });
  const page = await context.newPage();

  try {
    await verifySkeletonNavigation(
      {
        page,
        sourcePath: "/admin",
        destinationPath: "/admin/zawodnicy",
        screenshotName: "admin-zawodnicy",
      },
      testInfo,
    );
  } finally {
    await context.close();
  }
});
