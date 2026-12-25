import { expect, test } from "@playwright/test";
import { admin, SEED } from "../helpers/db";
import {
  hasAccount,
  MISSING_ACCOUNT_MESSAGE,
  storageStatePath,
} from "../helpers/accounts";

test.skip(
  !hasAccount("coach") || !hasAccount("coordinator"),
  MISSING_ACCOUNT_MESSAGE
);
test.describe.configure({ mode: "serial" });

const TRAINING = SEED.trainingU10Past;
const sessionPlanUrl = `/trener/${TRAINING}/konspekt`;

async function clearSessionPlan() {
  const { error } = await admin()
    .from("session_plans")
    .delete()
    .eq("training_id", TRAINING);
  if (error) throw new Error(`Czyszczenie konspektu E2E: ${error.message}`);
}

test.beforeEach(clearSessionPlan);
test.afterAll(clearSessionPlan);

test("koordynator dodaje, wyszukuje i archiwizuje ćwiczenie", async ({ browser }) => {
  const title = "E2E prowadzenie piłki";

  await admin()
    .from("exercises")
    .delete()
    .eq("club_id", SEED.clubA)
    .eq("title", title);

  const context = await browser.newContext({
    storageState: storageStatePath("coordinator"),
  });
  const page = await context.newPage();

  try {
    await page.goto("/koordynator/biblioteka");
    await page.getByRole("button", { name: "Dodaj ćwiczenie" }).click();
    await page.getByLabel(/Tytuł/).fill(title);
    await page.getByLabel("Opis").fill("Ćwiczenie testowe E2E");
    await page.getByLabel("Tematy").fill("Prowadzenie piłki");
    await page.getByRole("button", { name: "Zapisz" }).click();

    await expect(page.getByRole("heading", { name: title })).toBeVisible();

    await page.getByLabel("Wyszukaj").fill(title);
    await page.getByRole("button", { name: "Szukaj" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();

    const exerciseCard = page.getByRole("article").filter({ hasText: title });
    await exerciseCard.getByRole("button", { name: "Archiwizuj" }).click();
    await exerciseCard.getByRole("button", { name: "Potwierdź" }).click();
    await expect(page.getByRole("heading", { name: title })).not.toBeVisible();
  } finally {
    await context.close();
    await admin()
      .from("exercises")
      .delete()
      .eq("club_id", SEED.clubA)
      .eq("title", title);
  }
});

test("trener zapisuje dwa bloki, a ich kolejność pozostaje po odświeżeniu", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const coachPage = await context.newPage();

  try {
    await coachPage.goto(`/trener/${TRAINING}`);
    const sessionPlanLink = coachPage.getByRole("link", { name: "Konspekt" });
    await expect(sessionPlanLink).toBeVisible();
    await sessionPlanLink.click();

    await coachPage.getByRole("button", { name: "Dodaj pusty blok" }).first().click();
    await coachPage.getByLabel("Nazwa ćwiczenia").nth(0).fill("Pierwsze ćwiczenie");
    await coachPage.getByRole("button", { name: "Dodaj pusty blok" }).first().click();
    await coachPage.getByLabel("Nazwa ćwiczenia").nth(1).fill("Drugie ćwiczenie");
    await coachPage.getByRole("button", { name: "Przesuń wyżej: Drugie ćwiczenie" }).click();

    await expect
      .poll(
        async () => {
          const { data: plan, error: planError } = await admin()
            .from("session_plans")
            .select("id")
            .eq("training_id", TRAINING)
            .maybeSingle();
          if (planError) throw planError;
          if (!plan) return [];

          const { data, error } = await admin()
            .from("session_plan_blocks")
            .select("title")
            .eq("plan_id", plan.id)
            .eq("part", "wstepna")
            .order("position");
          if (error) throw error;
          return data?.map((block) => block.title) ?? [];
        },
        { timeout: 15_000 }
      )
      .toEqual(["Drugie ćwiczenie", "Pierwsze ćwiczenie"]);

    await coachPage.reload();
    await expect(coachPage.getByLabel("Nazwa ćwiczenia").nth(0)).toHaveValue(
      "Drugie ćwiczenie"
    );
    await expect(coachPage.getByLabel("Nazwa ćwiczenia").nth(1)).toHaveValue(
      "Pierwsze ćwiczenie"
    );
  } finally {
    await context.close();
  }
});

test("koordynator widzi konspekt tylko do odczytu", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coordinator"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await expect(page.getByText("Tylko do odczytu")).toBeVisible();
    await expect(page.getByLabel("Cel treningu")).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Oznacz jako gotowy" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Dodaj pusty blok" })
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("administrator zmienia ustawienia szkolenia, a zapis przetrwa odświeżenie", async ({
  browser,
}) => {
  const restoreSeedSettings = async () => {
    const { error } = await admin()
      .from("club_training_settings")
      .update({ program_profile: "pzpn", session_plans_enabled: true })
      .eq("club_id", SEED.clubA);
    if (error) throw new Error(`Przywracanie ustawień szkolenia E2E: ${error.message}`);
  };

  const context = await browser.newContext({
    storageState: storageStatePath("admin"),
  });
  const page = await context.newPage();

  try {
    await page.goto("/admin/szkolenie");
    await expect(page.getByRole("heading", { name: "Szkolenie" })).toBeVisible();

    const moduleSwitch = page.getByRole("switch", { name: "Konspekty treningów" });
    await expect(moduleSwitch).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("radio", { name: /Program Certyfikacji PZPN/ })).toBeChecked();

    await page.getByRole("radio", { name: /Standard/ }).check();
    await moduleSwitch.click();
    await expect(moduleSwitch).toHaveAttribute("aria-checked", "false");
    await page.getByRole("button", { name: "Zapisz ustawienia" }).click();
    await expect(page.getByText("Zapisano")).toBeVisible();

    const { data, error } = await admin()
      .from("club_training_settings")
      .select("program_profile, session_plans_enabled")
      .eq("club_id", SEED.clubA)
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ program_profile: "standard", session_plans_enabled: false });

    await page.reload();
    await expect(page.getByRole("switch", { name: "Konspekty treningów" })).toHaveAttribute(
      "aria-checked",
      "false"
    );
    await expect(page.getByRole("radio", { name: /Standard/ })).toBeChecked();
  } finally {
    await restoreSeedSettings();
    await context.close();
  }
});

test("administrator otwiera ustawienia szkolenia z menu panelu", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: storageStatePath("admin"),
  });
  const page = await context.newPage();

  try {
    await page.goto("/admin");
    const nav = page.getByRole("navigation", { name: "Nawigacja administratora" });
    await nav.getByRole("link", { name: "Szkolenie" }).click();
    await expect(page).toHaveURL(/\/admin\/szkolenie$/);
    await expect(page.getByRole("heading", { name: "Szkolenie" })).toBeVisible();
  } finally {
    await context.close();
  }
});

async function setSessionPlansEnabled(enabled: boolean) {
  const { error } = await admin()
    .from("club_training_settings")
    .update({ session_plans_enabled: enabled })
    .eq("club_id", SEED.clubA);
  if (error) throw new Error(`Ustawienie modułu konspektów E2E: ${error.message}`);
}

test("karta treningu pokazuje stan konspektu: brak, gotowy i szkic", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();
  const badge = page.locator(`a[href="${sessionPlanUrl}"]`);

  try {
    await page.goto("/trener");
    await expect(badge).toHaveAccessibleName("Konspekt: brak");

    const { error: insertError } = await admin().from("session_plans").insert({
      club_id: SEED.clubA,
      training_id: TRAINING,
      status: "ready",
      ready_at: new Date().toISOString(),
    });
    if (insertError) throw new Error(`Tworzenie konspektu E2E: ${insertError.message}`);
    await page.reload();
    await expect(badge).toHaveAccessibleName("Konspekt: Gotowy");

    const { error: updateError } = await admin()
      .from("session_plans")
      .update({ status: "draft", ready_at: null })
      .eq("training_id", TRAINING);
    if (updateError) throw new Error(`Zmiana konspektu E2E: ${updateError.message}`);
    await page.reload();
    await expect(badge).toHaveAccessibleName("Konspekt: Szkic");

    await badge.click();
    await expect(page).toHaveURL(new RegExp(`${sessionPlanUrl}$`));
  } finally {
    await context.close();
  }
});

test("przy wyłączonym module nie ma znacznika ani przycisku konspektu", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await setSessionPlansEnabled(false);

    await page.goto("/trener");
    await expect(page.getByText("Twój trening").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: /^Konspekt:/ })).toHaveCount(0);

    await page.goto(`/trener/${TRAINING}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Ładowanie protokołu jednostki…")).toHaveCount(0);
    await expect(page.locator(`a[href="${sessionPlanUrl}"]`)).toHaveCount(0);
  } finally {
    await setSessionPlansEnabled(true);
    await context.close();
  }
});

const PRINT_GOAL = "Cel E2E: prowadzenie piłki ze zmianą kierunku";
const PRINT_BLOCKS = ["Rozgrzewka E2E z piłką", "Gra 4 na 4 E2E", "Rozciąganie E2E"];

async function createPrintablePlan() {
  const { data: plan, error } = await admin()
    .from("session_plans")
    .insert({ club_id: SEED.clubA, training_id: TRAINING, goal: PRINT_GOAL, equipment: "10 piłek" })
    .select("id")
    .single();
  if (error) throw new Error(`Tworzenie konspektu do druku E2E: ${error.message}`);

  const parts = ["wstepna", "glowna", "koncowa"] as const;
  const { error: blocksError } = await admin()
    .from("session_plan_blocks")
    .insert(
      PRINT_BLOCKS.map((title, index) => ({
        plan_id: plan.id,
        club_id: SEED.clubA,
        part: parts[index],
        position: 0,
        title,
        duration_min: 15,
      }))
    );
  if (blocksError) throw new Error(`Tworzenie bloków do druku E2E: ${blocksError.message}`);
}

test("strona druku w obu układach zawiera cel i tytuły bloków", async ({ browser }) => {
  await createPrintablePlan();
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    for (const layout of ["pzpn", "forma"] as const) {
      await page.goto(`${sessionPlanUrl}/druk?uklad=${layout}`);
      const documentArticle = page.locator(`[data-print-layout="${layout}"]`);
      await expect(documentArticle).toBeVisible();
      await expect(documentArticle.getByText(PRINT_GOAL)).toBeVisible();
      for (const title of PRINT_BLOCKS) {
        await expect(documentArticle.getByText(title)).toBeVisible();
      }
      await expect(page.getByRole("button", { name: "Drukuj / zapisz PDF" })).toBeVisible();
      await expect(page).toHaveTitle(/^Konspekt_.+_\d{4}-\d{2}-\d{2}$/);
    }

    // Klub w profilu PZPN domyślnie drukuje układ PZPN i może przełączyć na FORMA.
    await page.goto(`${sessionPlanUrl}/druk`);
    await expect(page.locator('[data-print-layout="pzpn"]')).toBeVisible();
    await page.getByRole("link", { name: "Układ FORMA" }).click();
    await expect(page.locator('[data-print-layout="forma"]')).toBeVisible();
  } finally {
    await context.close();
  }
});

test("w profilu Standard strona druku nie pokazuje układu PZPN", async ({ browser }) => {
  await createPrintablePlan();
  const setProfile = async (programProfile: "standard" | "pzpn") => {
    const { error } = await admin()
      .from("club_training_settings")
      .update({ program_profile: programProfile })
      .eq("club_id", SEED.clubA);
    if (error) throw new Error(`Zmiana profilu programu E2E: ${error.message}`);
  };
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await setProfile("standard");
    await page.goto(`${sessionPlanUrl}/druk?uklad=pzpn`);
    await expect(page.locator('[data-print-layout="forma"]')).toBeVisible();
    await expect(page.locator('[data-print-layout="pzpn"]')).toHaveCount(0);
    await expect(page.getByText(/PZPN/)).toHaveCount(0);
  } finally {
    await setProfile("pzpn");
    await context.close();
  }
});

test("„Eksportuj PDF” w edytorze otwiera stronę druku i okno drukowania", async ({ browser }) => {
  await createPrintablePlan();

  for (const account of ["coach", "coordinator"] as const) {
    const context = await browser.newContext({
      storageState: storageStatePath(account),
    });
    // Zamiast prawdziwego okna drukowania zapisujemy, że zostało wywołane.
    await context.addInitScript(() => {
      window.print = () => {
        document.documentElement.dataset.printCalled = "true";
      };
    });
    const page = await context.newPage();

    try {
      await page.goto(sessionPlanUrl);
      await page.getByRole("button", { name: "Eksportuj PDF" }).click();
      await expect(page).toHaveURL(new RegExp(`${sessionPlanUrl}/druk\\?drukuj=1$`));
      await expect(page.locator("[data-print-layout]")).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-print-called", "true");
    } finally {
      await context.close();
    }
  }
});

test("„Oznacz jako gotowy” w profilu PZPN pokazuje brakujące pola, a po ich uzupełnieniu ustawia status", async ({
  browser,
}) => {
  // Pusty cel w konspekcie, żeby nie podstawił się cel z danych treningu.
  const { error } = await admin()
    .from("session_plans")
    .insert({ club_id: SEED.clubA, training_id: TRAINING, goal: "" });
  if (error) throw new Error(`Tworzenie pustego konspektu E2E: ${error.message}`);

  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();
  const markReady = page.getByRole("button", { name: "Oznacz jako gotowy" });

  try {
    await page.goto(sessionPlanUrl);
    await markReady.click();

    const readyAlert = page.getByText("Uzupełnij wymagane pola, aby oznaczyć konspekt jako gotowy.");
    await expect(readyAlert).toBeVisible();
    await expect(page.getByText("Uzupełnij cel konspektu.")).toBeVisible();
    await expect(page.getByText("Uzupełnij sprzęt.")).toBeVisible();
    await expect(page.getByText("Dodaj blok do tej części.")).toHaveCount(3);
    await expect(page.getByText("Status: szkic")).toBeVisible();

    await page.getByLabel("Cel treningu").fill("Cel E2E: gotowość konspektu");
    await page.getByLabel("Sprzęt").fill("Piłki i pachołki");
    const addBlockButtons = page.getByRole("button", { name: "Dodaj pusty blok" });
    for (const [index, title] of ["Wstęp E2E", "Główna E2E", "Koniec E2E"].entries()) {
      await addBlockButtons.nth(index).click();
      await page.getByLabel("Nazwa ćwiczenia").nth(index).fill(title);
      await page.getByLabel(/^Czas ćwiczenia/).nth(index).fill("15");
    }

    await markReady.click();
    await expect(page.getByText("Status: gotowy")).toBeVisible();
    await expect(readyAlert).toHaveCount(0);

    const { data, error: readError } = await admin()
      .from("session_plans")
      .select("status, ready_at")
      .eq("training_id", TRAINING)
      .single();
    expect(readError).toBeNull();
    expect(data?.status).toBe("ready");
    expect(data?.ready_at).not.toBeNull();
  } finally {
    await context.close();
  }
});
