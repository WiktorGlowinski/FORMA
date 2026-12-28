import { expect, test } from "@playwright/test";
import { admin, SEED, signedIn } from "../helpers/db";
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
    await page.getByRole("button", { name: "Narysuj schemat" }).click();
    await expect(page.getByRole("dialog", { name: "Edytor schematu ćwiczenia" })).toBeVisible();
    await page.getByRole("button", { name: "Zapisz schemat" }).click();
    await expect(page.getByRole("button", { name: "Edytuj schemat" })).toBeVisible();
    await page.getByRole("button", { name: "Zapisz" }).click();

    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.reload();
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
    const sessionPlanLink = coachPage.getByRole("link", { name: "Konspekt", exact: true });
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
    await expect(page.getByText("Uzupełnij cel gry.")).toBeVisible();
    await expect(page.getByText("Uzupełnij działania.")).toBeVisible();
    await expect(page.getByText("Uzupełnij sprzęt.")).toBeVisible();
    await expect(page.getByText("Dodaj blok do tej części.")).toHaveCount(3);
    await expect(page.getByText("Status: szkic")).toBeVisible();

    await page.getByLabel("Cel treningu").fill("Cel E2E: gotowość konspektu");
    await page.getByLabel("Cel gry").fill("Zdobyć bramkę po szybkiej akcji");
    await page.getByLabel("Działania").fill("Prowadzenie, podanie, finalizacja");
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

test("eksport PDF zaraz po zmianie celu zapisuje i pokazuje nowy cel", async ({ browser }) => {
  const newGoal = "Cel E2E: szybki zapis przed drukiem PDF";
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  await context.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printCalled = "true";
    };
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await page.getByLabel("Cel treningu").fill(newGoal);
    // Klikamy natychmiast bez czekania na 1,5 s autozapisu.
    await page.getByRole("button", { name: "Eksportuj PDF" }).click();
    await expect(page).toHaveURL(new RegExp(`${sessionPlanUrl}/druk\\?drukuj=1$`));
    await expect(page.locator("[data-print-layout]").getByText(newGoal)).toBeVisible();
  } finally {
    await context.close();
  }
});

test("trener dodaje ćwiczenie z biblioteki do części głównej i widzi je po przeładowaniu", async ({
  browser,
}) => {
  const exerciseTitle = "E2E ćwiczenie do biblioteki w edytorze";
  const { data: exercise, error: insertError } = await admin()
    .from("exercises")
    .insert({
      club_id: SEED.clubA,
      title: exerciseTitle,
      description: "Opis ćwiczenia E2E z biblioteki",
      default_duration_min: 12,
      visibility: "club",
    })
    .select("id")
    .single();
  if (insertError) throw new Error(`Tworzenie ćwiczenia E2E: ${insertError.message}`);

  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    const mainPart = page.locator("section").filter({
      has: page.getByRole("heading", { name: "Część główna" }),
    });
    await mainPart.getByRole("button", { name: "Dodaj z biblioteki" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Wyszukaj ćwiczenie").fill(exerciseTitle);
    const item = dialog.getByRole("article").filter({ hasText: exerciseTitle });
    await item.getByRole("button", { name: "Wybierz" }).click();
    await expect(dialog).toHaveCount(0);

    await expect
      .poll(
        async () => {
          const { data: plan } = await admin()
            .from("session_plans")
            .select("id")
            .eq("training_id", TRAINING)
            .maybeSingle();
          if (!plan) return [];
          const { data: blocks } = await admin()
            .from("session_plan_blocks")
            .select("title, exercise_id, part")
            .eq("plan_id", plan.id)
            .eq("part", "glowna");
          return (blocks ?? []).map((b) => ({ title: b.title, exerciseId: b.exercise_id }));
        },
        { timeout: 15_000 }
      )
      .toContainEqual({ title: exerciseTitle, exerciseId: exercise.id });

    await page.reload();
    await expect(page.getByLabel("Nazwa ćwiczenia").first()).toHaveValue(exerciseTitle);
  } finally {
    await context.close();
    await admin().from("exercises").delete().eq("id", exercise.id);
  }
});

test("trener zapisuje szablon i wczytuje go do pustego konspektu innego treningu", async ({
  browser,
}) => {
  const otherTraining = SEED.trainingU10Today;
  const templateName = "E2E szablon konspektu";
  const templateGoal = "Cel E2E z szablonu";
  const templateBlockTitle = "Gra zadaniowa z szablonu E2E";

  await admin().from("session_plans").delete().eq("training_id", otherTraining);
  await admin()
    .from("session_plans")
    .delete()
    .eq("club_id", SEED.clubA)
    .is("training_id", null)
    .eq("template_name", templateName);

  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await page.getByLabel("Cel treningu").fill(templateGoal);
    await page.getByRole("button", { name: "Dodaj pusty blok" }).first().click();
    await page.getByLabel("Nazwa ćwiczenia").first().fill(templateBlockTitle);

    await page.getByRole("button", { name: "Zapisz jako szablon" }).click();
    const saveDialog = page.getByRole("dialog");
    await expect(saveDialog).toBeVisible();
    await saveDialog.getByLabel("Nazwa szablonu").fill(templateName);
    await saveDialog.getByRole("button", { name: "Zapisz szablon" }).click();
    await expect(saveDialog).toHaveCount(0);
    await expect(page.getByText(`Zapisano szablon „${templateName}”.`)).toBeVisible();

    await page.goto(`/trener/${otherTraining}/konspekt`);
    await page.getByRole("button", { name: "Wczytaj szablon" }).click();
    const loadDialog = page.getByRole("dialog");
    await expect(loadDialog).toBeVisible();
    const templateCard = loadDialog.getByRole("article").filter({ hasText: templateName });
    await templateCard.getByRole("button", { name: "Wybierz" }).click();

    // Gdy konspekt miał już cel z treningu, pojawi się potwierdzenie.
    const confirmBtn = loadDialog.getByRole("button", { name: "Potwierdź" });
    if (await confirmBtn.isVisible().catch(() => false)) {
      await confirmBtn.click();
    }

    await expect(loadDialog).toHaveCount(0);
    await expect(page.getByLabel("Cel treningu")).toHaveValue(templateGoal);
    await expect(page.getByLabel("Nazwa ćwiczenia").first()).toHaveValue(templateBlockTitle);
  } finally {
    await context.close();
    await admin().from("session_plans").delete().eq("training_id", otherTraining);
    await admin()
      .from("session_plans")
      .delete()
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .eq("template_name", templateName);
  }
});

test("karta celu po ocenie zapisuje wynik i wniosek, a koordynator widzi je tylko do odczytu", async ({
  browser,
}) => {
  const goalText = "Cel E2E: weryfikacja po treningu";
  const noteText = "Wniosek E2E: wydłużyć grę główną o 5 min.";

  const { data: plan, error: planError } = await admin()
    .from("session_plans")
    .insert({ club_id: SEED.clubA, training_id: TRAINING, goal: goalText, status: "draft" })
    .select("id")
    .single();
  if (planError) throw new Error(`Tworzenie konspektu do oceny E2E: ${planError.message}`);

  const { data: trainingRow, error: trainingError } = await admin()
    .from("trainings")
    .select("status")
    .eq("id", TRAINING)
    .single();
  if (trainingError) throw new Error(`Odczyt statusu treningu E2E: ${trainingError.message}`);

  const { data: existingEvals } = await admin()
    .from("evaluations")
    .select("player_id, is_present, score")
    .eq("training_id", TRAINING);

  const { data: teamPlayers } = await admin()
    .from("players")
    .select("id")
    .eq("current_team_id", SEED.teamU10)
    .eq("is_active", true);

  const coachContext = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const coordinatorContext = await browser.newContext({
    storageState: storageStatePath("coordinator"),
  });
  const coachPage = await coachContext.newPage();
  const coordinatorPage = await coordinatorContext.newPage();

  try {
    await admin()
      .from("trainings")
      .update({ status: "completed" })
      .eq("id", TRAINING);

    const existingIds = new Set((existingEvals ?? []).map((item) => item.player_id));
    const missingRows = (teamPlayers ?? [])
      .filter((player) => !existingIds.has(player.id))
      .map((player) => ({
        club_id: SEED.clubA,
        training_id: TRAINING,
        player_id: player.id,
        is_present: true,
        score: "0",
      }));
    if (missingRows.length > 0) {
      await admin().from("evaluations").insert(missingRows);
    }

    await coachPage.goto(`/trener/${TRAINING}`);
    await expect(coachPage.getByText("Wszyscy zawodnicy ocenieni.")).toBeVisible();
    await expect(coachPage.getByRole("heading", { name: "Cel konspektu osiągnięty?" })).toBeVisible();

    await coachPage.getByRole("button", { name: "Częściowo" }).click();
    await coachPage.getByLabel("Wnioski po treningu").fill(noteText);
    await coachPage.getByRole("button", { name: "Zapisz odpowiedź" }).click();
    await expect(coachPage.getByText("Zapisano: Częściowo")).toBeVisible();

    await coachPage.goto(sessionPlanUrl);
    await expect(coachPage.getByRole("heading", { name: "Po treningu" })).toBeVisible();
    await expect(coachPage.getByText("Zapisano: Częściowo")).toBeVisible();
    await expect(coachPage.getByText(noteText)).toBeVisible();

    await coordinatorPage.goto(sessionPlanUrl);
    await expect(coordinatorPage.getByRole("heading", { name: "Po treningu" })).toBeVisible();
    await expect(coordinatorPage.getByText("Częściowo")).toBeVisible();
    await expect(coordinatorPage.getByText(noteText)).toBeVisible();
    await expect(coordinatorPage.getByRole("button", { name: "Zmień" })).toHaveCount(0);
    await expect(coordinatorPage.getByRole("button", { name: "Zapisz odpowiedź" })).toHaveCount(0);
  } finally {
    await coachContext.close();
    await coordinatorContext.close();
    await admin().from("session_plan_outcomes").delete().eq("plan_id", plan.id);
    await admin().from("trainings").update({ status: trainingRow.status }).eq("id", TRAINING);
    const existingIds = new Set((existingEvals ?? []).map((item) => item.player_id));
    const insertedIds = (teamPlayers ?? [])
      .map((player) => player.id)
      .filter((id) => !existingIds.has(id));
    if (insertedIds.length > 0) {
      await admin()
        .from("evaluations")
        .delete()
        .eq("training_id", TRAINING)
        .in("player_id", insertedIds);
    }
  }
});

test("koordynator zmienia nazwę i archiwizuje szablon, a trener nie zmienia cudzego szablonu", async ({
  browser,
}) => {
  const originalName = "E2E szablon do zmiany nazwy";
  const renamedName = "E2E szablon zmieniona nazwa";

  const { data: template, error: insertError } = await admin()
    .from("session_plans")
    .insert({
      club_id: SEED.clubA,
      training_id: null,
      template_name: originalName,
      goal: "Cel E2E szablonu",
      status: "draft",
    })
    .select("id")
    .single();
  if (insertError) throw new Error(`Tworzenie szablonu E2E: ${insertError.message}`);

  const coachContext = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const coachPage = await coachContext.newPage();

  try {
    const coordinatorClient = await signedIn("coordinator");
    const coachClient = await signedIn("coach");

    // Trener (niebędący autorem) nie może zmienić nazwy ani zarchiwizować cudzego szablonu.
    const { data: coachRenameData, error: coachRenameError } = await coachClient
      .from("session_plans")
      .update({ template_name: "Próba trenera E2E" })
      .eq("id", template.id)
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .is("archived_at", null)
      .select("id")
      .single();
    expect(coachRenameData).toBeNull();
    expect(coachRenameError).not.toBeNull();

    const { data: coachArchiveData, error: coachArchiveError } = await coachClient
      .from("session_plans")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", template.id)
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .is("archived_at", null)
      .select("id")
      .single();
    expect(coachArchiveData).toBeNull();
    expect(coachArchiveError).not.toBeNull();

    const { data: unchanged } = await admin()
      .from("session_plans")
      .select("template_name, archived_at")
      .eq("id", template.id)
      .single();
    expect(unchanged?.template_name).toBe(originalName);
    expect(unchanged?.archived_at).toBeNull();

    // Koordynator zmienia nazwę — nowa nazwa jest widoczna w „Wczytaj szablon” w edytorze trenera.
    const { data: renamed, error: renameError } = await coordinatorClient
      .from("session_plans")
      .update({ template_name: renamedName })
      .eq("id", template.id)
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .is("archived_at", null)
      .select("id, template_name")
      .single();
    expect(renameError).toBeNull();
    expect(renamed?.template_name).toBe(renamedName);

    await coachPage.goto(sessionPlanUrl);
    await coachPage.getByRole("button", { name: "Wczytaj szablon" }).click();
    const loadDialog = coachPage.getByRole("dialog");
    await expect(loadDialog).toBeVisible();
    await expect(loadDialog.getByRole("heading", { name: renamedName })).toBeVisible();
    await loadDialog.getByRole("button", { name: "Zamknij" }).click();

    // Koordynator archiwizuje szablon — znika z listy aktywnych i z okna w edytorze.
    const { data: archived, error: archiveError } = await coordinatorClient
      .from("session_plans")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", template.id)
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .is("archived_at", null)
      .select("id")
      .single();
    expect(archiveError).toBeNull();
    expect(archived?.id).toBe(template.id);

    // Ponowna archiwizacja (0 zmienionych wierszy) z .select("id").single() daje błąd.
    const { data: archivedAgain, error: archiveAgainError } = await coordinatorClient
      .from("session_plans")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", template.id)
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .is("archived_at", null)
      .select("id")
      .single();
    expect(archivedAgain).toBeNull();
    expect(archiveAgainError).not.toBeNull();

    // Zarchiwizowany szablon nie jest zwracany przez zapytania aktywnych szablonów (listTemplates / applyTemplate).
    const { data: activeTemplate } = await coordinatorClient
      .from("session_plans")
      .select("id")
      .eq("id", template.id)
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .is("archived_at", null)
      .maybeSingle();
    expect(activeTemplate).toBeNull();

    await coachPage.getByRole("button", { name: "Wczytaj szablon" }).click();
    await expect(loadDialog).toBeVisible();
    await expect(loadDialog.getByRole("heading", { name: renamedName })).toHaveCount(0);
  } finally {
    await coachContext.close();
    await admin().from("session_plans").delete().eq("id", template.id);
  }
});

// Minimalny poprawny plik PNG 1x1 (bez zewnętrznych zasobów).
const TEST_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

test("grafika w bloku zapisuje się, jest widoczna po przeładowaniu i na stronie druku", async ({
  browser,
}) => {
  const uploadedPaths: string[] = [];
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await page.getByRole("button", { name: "Dodaj pusty blok" }).first().click();
    await page.getByRole("button", { name: "Opis, organizacja i wskazówki" }).first().click();

    await page.locator('input[type="file"][aria-label="Grafika ćwiczenia"]').first().setInputFiles({
      name: "schemat.png",
      mimeType: "image/png",
      buffer: TEST_PNG_BUFFER,
    });

    await expect(page.getByAltText("Podgląd grafiki ćwiczenia").first()).toBeVisible();

    await expect
      .poll(
        async () => {
          const { data: plan } = await admin()
            .from("session_plans")
            .select("id")
            .eq("training_id", TRAINING)
            .maybeSingle();
          if (!plan) return null;
          const { data: blocks } = await admin()
            .from("session_plan_blocks")
            .select("image_path")
            .eq("plan_id", plan.id);
          return blocks?.[0]?.image_path ?? null;
        },
        { timeout: 15_000 }
      )
      .toMatch(new RegExp(`^${SEED.clubA}/.+\\.webp$`));

    const { data: plan } = await admin()
      .from("session_plans")
      .select("id")
      .eq("training_id", TRAINING)
      .single();
    const { data: block } = await admin()
      .from("session_plan_blocks")
      .select("image_path")
      .eq("plan_id", plan!.id)
      .single();
    if (block?.image_path) uploadedPaths.push(block.image_path);

    await page.reload();
    await expect(page.getByAltText("Podgląd grafiki ćwiczenia").first()).toBeVisible();

    await page.goto(`${sessionPlanUrl}/druk?uklad=forma`);
    await expect(page.locator('[data-print-layout="forma"] img').first()).toBeVisible();
  } finally {
    await context.close();
    if (uploadedPaths.length > 0) {
      await admin().storage.from("session-plan-images").remove(uploadedPaths);
    }
  }
});

test("grafika ćwiczenia przechodzi przez Dodaj z biblioteki i Zapisz jako szablon", async ({
  browser,
}) => {
  const imagePath = `${SEED.clubA}/11111111-1111-4111-8111-111111111111.png`;
  const exerciseTitle = "E2E ćwiczenie z grafiką";
  const templateName = "E2E szablon z grafiką";

  const { error: uploadError } = await admin()
    .storage.from("session-plan-images")
    .upload(imagePath, TEST_PNG_BUFFER, { contentType: "image/png", upsert: true });
  if (uploadError) throw new Error(`Upload grafiki E2E: ${uploadError.message}`);

  const { data: exercise, error: exerciseError } = await admin()
    .from("exercises")
    .insert({
      club_id: SEED.clubA,
      title: exerciseTitle,
      image_path: imagePath,
      visibility: "club",
    })
    .select("id")
    .single();
  if (exerciseError) throw new Error(`Tworzenie ćwiczenia E2E: ${exerciseError.message}`);

  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    const mainPart = page.locator("section").filter({
      has: page.getByRole("heading", { name: "Część główna" }),
    });
    await mainPart.getByRole("button", { name: "Dodaj z biblioteki" }).click();
    const pickerDialog = page.getByRole("dialog");
    await pickerDialog.getByLabel("Wyszukaj ćwiczenie").fill(exerciseTitle);
    await pickerDialog
      .getByRole("article")
      .filter({ hasText: exerciseTitle })
      .getByRole("button", { name: "Wybierz" })
      .click();
    await expect(pickerDialog).toHaveCount(0);

    await page.getByRole("button", { name: "Zapisz jako szablon" }).click();
    const saveDialog = page.getByRole("dialog");
    await saveDialog.getByLabel("Nazwa szablonu").fill(templateName);
    await saveDialog.getByRole("button", { name: "Zapisz szablon" }).click();
    await expect(saveDialog).toHaveCount(0);

    const { data: template } = await admin()
      .from("session_plans")
      .select("id")
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .eq("template_name", templateName)
      .single();
    expect(template).not.toBeNull();

    const { data: templateBlocks } = await admin()
      .from("session_plan_blocks")
      .select("image_path")
      .eq("plan_id", template!.id);
    expect(templateBlocks?.map((b) => b.image_path)).toContain(imagePath);
  } finally {
    await context.close();
    await admin()
      .from("session_plans")
      .delete()
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .eq("template_name", templateName);
    await admin().from("exercises").delete().eq("id", exercise.id);
    await admin().storage.from("session-plan-images").remove([imagePath]);
  }
});

test("izolacja grafik: klub B nie odczyta pliku klubu A i baza odrzuci cudzy image_path", async () => {
  const clubAPath = `${SEED.clubA}/22222222-2222-4222-8222-222222222222.png`;
  const { error: uploadError } = await admin()
    .storage.from("session-plan-images")
    .upload(clubAPath, TEST_PNG_BUFFER, { contentType: "image/png", upsert: true });
  if (uploadError) throw new Error(`Upload grafiki klubu A: ${uploadError.message}`);

  try {
    const foreignClient = await signedIn("foreign");
    const { data: signedData, error: signedError } = await foreignClient.storage
      .from("session-plan-images")
      .createSignedUrl(clubAPath, 3600);
    expect(signedData?.signedUrl ?? null).toBeNull();
    expect(signedError).not.toBeNull();

    const { data: downloadedData, error: downloadError } = await foreignClient.storage
      .from("session-plan-images")
      .download(clubAPath);
    expect(downloadedData).toBeNull();
    expect(downloadError).not.toBeNull();

    const coachClient = await signedIn("coach");
    const foreignPath = `${SEED.clubB}/33333333-3333-4333-8333-333333333333.png`;
    const { error: rpcError } = await coachClient.rpc("save_session_plan", {
      p_plan: { training_id: TRAINING, goal: "Test RLS grafiki", equipment: null, notes: null },
      p_blocks: [
        {
          part: "wstepna",
          position: 0,
          exercise_id: null,
          title: "Blok z cudzą grafiką",
          duration_min: 10,
          description: null,
          organization: null,
          coaching_points: null,
          image_path: foreignPath,
        },
      ],
    });
    expect(rpcError).not.toBeNull();
  } finally {
    await admin().storage.from("session-plan-images").remove([clubAPath]);
  }
});

test("nowe pola PZPN, przybory z liczbami, szablon i druk PZPN działają spójnie", async ({
  browser,
}) => {
  const otherTraining = SEED.trainingU10Today;
  const templateName = "E2E szablon PZPN";
  const gameObjective = "Zdobywanie przestrzeni w ataku szybkim";
  const gamePrinciples = "Szerokość i głębokość ataku";
  const actionsText = "Podanie penetrujące, wyjście na pozycję";

  await admin().from("session_plans").delete().eq("training_id", otherTraining);
  await admin()
    .from("session_plans")
    .delete()
    .eq("club_id", SEED.clubA)
    .is("training_id", null)
    .eq("template_name", templateName);

  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await expect(page.getByRole("heading", { name: "Model gry" })).toBeVisible();

    await page.getByLabel("Cel treningu").fill("Cel treningu E2E PZPN");
    await page.getByLabel("Cel gry").fill(gameObjective);
    await page.getByLabel("Zasady gry").fill(gamePrinciples);
    await page.getByLabel("Działania").fill(actionsText);
    await page.getByLabel("Nr zajęć").fill("7");
    await page.getByLabel("Liczba zawodników").fill("14");

    await page.getByRole("button", { name: "piłki", exact: true }).click();
    await page.getByLabel("Liczba: piłki").fill("12");
    await page.getByRole("button", { name: "stożki", exact: true }).click();

    await expect
      .poll(
        async () => {
          const { data: plan } = await admin()
            .from("session_plans")
            .select("game_objective, game_principles, actions, session_number, player_count, equipment_items")
            .eq("training_id", TRAINING)
            .maybeSingle();
          return plan;
        },
        { timeout: 15_000 }
      )
      .toMatchObject({
        game_objective: gameObjective,
        game_principles: gamePrinciples,
        actions: actionsText,
        session_number: 7,
        player_count: 14,
      });

    // Druk PZPN zawiera tytuł wzoru, nowe nagłówki i wpisane wartości.
    await page.goto(`${sessionPlanUrl}/druk?uklad=pzpn`);
    const doc = page.locator('[data-print-layout="pzpn"]');
    await expect(doc).toBeVisible();
    await expect(doc.getByText(/KONSPEKT TRENINGOWY/)).toBeVisible();
    await expect(doc.getByRole("columnheader", { name: "Grafika" })).toHaveCount(3);
    await expect(doc.getByRole("columnheader", { name: "Opis / Ograniczenia" })).toHaveCount(3);
    await expect(doc.getByRole("columnheader", { name: "Czas" })).toHaveCount(3);
    await expect(doc.getByText(gameObjective)).toBeVisible();
    await expect(doc.getByText(gamePrinciples)).toBeVisible();
    await expect(doc.getByText(actionsText)).toBeVisible();
    await expect(doc.getByText("12")).toBeVisible();
    await expect(doc.getByText("✓")).toBeVisible();

    // Szablon przenosi nowe pola do innego treningu.
    await page.goto(sessionPlanUrl);
    await page.getByRole("button", { name: "Zapisz jako szablon" }).click();
    const saveDialog = page.getByRole("dialog");
    await saveDialog.getByLabel("Nazwa szablonu").fill(templateName);
    await saveDialog.getByRole("button", { name: "Zapisz szablon" }).click();
    await expect(saveDialog).toHaveCount(0);

    await page.goto(`/trener/${otherTraining}/konspekt`);
    await page.getByRole("button", { name: "Wczytaj szablon" }).click();
    const loadDialog = page.getByRole("dialog");
    await loadDialog
      .getByRole("article")
      .filter({ hasText: templateName })
      .getByRole("button", { name: "Wybierz" })
      .click();
    const confirmBtn = loadDialog.getByRole("button", { name: "Potwierdź" });
    if (await confirmBtn.isVisible().catch(() => false)) {
      await confirmBtn.click();
    }
    await expect(loadDialog).toHaveCount(0);
    await expect(page.getByLabel("Cel gry")).toHaveValue(gameObjective);
    await expect(page.getByLabel("Działania")).toHaveValue(actionsText);
    await expect(page.getByLabel("Nr zajęć")).toHaveValue("7");
    await expect(page.getByLabel("Liczba zawodników")).toHaveValue("14");
  } finally {
    await context.close();
    await admin().from("session_plans").delete().eq("training_id", otherTraining);
    await admin()
      .from("session_plans")
      .delete()
      .eq("club_id", SEED.clubA)
      .is("training_id", null)
      .eq("template_name", templateName);
  }
});

test("w profilu Standard edytor nie pokazuje słowa PZPN i chowa pola w Więcej szczegółów", async ({
  browser,
}) => {
  const setProfile = async (programProfile: "standard" | "pzpn") => {
    await admin()
      .from("club_training_settings")
      .update({ program_profile: programProfile })
      .eq("club_id", SEED.clubA);
  };
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await setProfile("standard");
    await page.goto(sessionPlanUrl);
    await expect(page.getByRole("button", { name: "Więcej szczegółów" })).toBeVisible();
    await expect(page.getByText(/PZPN/)).toHaveCount(0);
  } finally {
    await setProfile("pzpn");
    await context.close();
  }
});

test("import konspektu z tekstu tworzy 3 części, zapisuje szkic i dodaje ćwiczenia do biblioteki", async ({
  browser,
}) => {
  const importedText = [
    "Temat zajęć: Budowanie gry od bramki",
    "Cel: Spokojne wyprowadzenie piłki pod presją",
    "Cel gry: Minąć pierwszą linię pressingu",
    "Zasady gry: Szerokość obrońców",
    "Działania: Podanie, przyjęcie kierunkowe",
    "Nr zajęć: 9",
    "Liczba zawodników: 12",
    "Przybory: piłki 10, stożki ✓",
    "",
    "CZĘŚĆ WSTĘPNA",
    "Rozgrzewka E2E z piłką 10 min",
    "Przebieg: Prowadzenie i podania w parach.",
    "",
    "CZĘŚĆ GŁÓWNA",
    "Gra E2E budowanie 4v2 20 min",
    "Organizacja: Pole 25x20 m.",
    "",
    "CZĘŚĆ KOŃCOWA",
    "Wyciszenie E2E 5 min",
  ].join("\n");

  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await page.getByRole("button", { name: "Importuj konspekt" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("Tekst konspektu").fill(importedText);
    await dialog.getByRole("button", { name: "Analizuj tekst" }).click();
    await expect(dialog.getByRole("heading", { name: "Część wstępna" })).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Część główna" })).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Część końcowa" })).toBeVisible();

    await dialog.getByLabel("Zapisz ćwiczenia także do biblioteki klubu").check();
    await dialog.getByRole("button", { name: "Zapisz jako szkic" }).click();
    const confirmBtn = dialog.getByRole("button", { name: "Potwierdź" });
    if (await confirmBtn.isVisible().catch(() => false)) {
      await confirmBtn.click();
    }
    await expect(dialog).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("Status: szkic")).toBeVisible();
    await expect(page.getByLabel("Cel treningu")).toHaveValue(
      "Spokojne wyprowadzenie piłki pod presją"
    );
    await expect(page.getByLabel("Nazwa ćwiczenia").nth(0)).toHaveValue(
      "Rozgrzewka E2E z piłką"
    );

    const { data: addedExercises } = await admin()
      .from("exercises")
      .select("title")
      .eq("club_id", SEED.clubA)
      .in("title", [
        "Rozgrzewka E2E z piłką",
        "Gra E2E budowanie 4v2",
        "Wyciszenie E2E",
      ]);
    expect(addedExercises?.length).toBe(3);
  } finally {
    await context.close();
    await admin()
      .from("exercises")
      .delete()
      .eq("club_id", SEED.clubA)
      .in("title", [
        "Rozgrzewka E2E z piłką",
        "Gra E2E budowanie 4v2",
        "Wyciszenie E2E",
      ]);
  }
});

test("import pliku .docx z tabelą i 2 grafikami zapisuje bloki i grafiki w edytorze", async ({
  browser,
}) => {
  const uploadedPaths: string[] = [];
  const context = await browser.newContext({
    storageState: storageStatePath("coach"),
  });
  const page = await context.newPage();

  try {
    await page.goto(sessionPlanUrl);
    await page.getByRole("button", { name: "Importuj konspekt" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "Plik Word lub PDF" }).click();
    await dialog
      .locator('input[type="file"][aria-label="Plik konspektu Word lub PDF"]')
      .setInputFiles("e2e/fixtures/konspekt-przyklad.docx");

    await expect(dialog.getByRole("heading", { name: "Część wstępna" })).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Część główna" })).toBeVisible();

    await dialog.getByRole("button", { name: "Zapisz jako szkic" }).click();
    const confirmBtn = dialog.getByRole("button", { name: "Potwierdź" });
    if (await confirmBtn.isVisible().catch(() => false)) {
      await confirmBtn.click();
    }
    await expect(dialog).toHaveCount(0);

    await page.reload();
    await expect(page.getByAltText("Podgląd grafiki ćwiczenia").first()).toBeVisible();

    const { data: plan } = await admin()
      .from("session_plans")
      .select("id")
      .eq("training_id", TRAINING)
      .maybeSingle();
    if (plan) {
      const { data: blocks } = await admin()
        .from("session_plan_blocks")
        .select("image_path")
        .eq("plan_id", plan.id);
      for (const block of blocks ?? []) {
        if (block.image_path) uploadedPaths.push(block.image_path);
      }
      expect(uploadedPaths.length).toBeGreaterThanOrEqual(1);
    }
  } finally {
    await context.close();
    if (uploadedPaths.length > 0) {
      await admin().storage.from("session-plan-images").remove(uploadedPaths);
    }
  }
});
