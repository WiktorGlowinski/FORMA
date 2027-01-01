import { expect, test, type Page, type Request } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { admin } from "../helpers/db";
import { ACCOUNTS, hasAccount, MISSING_ACCOUNT_MESSAGE, PASSWORD, storageStatePath } from "../helpers/accounts";

/**
 * Zakładanie klubu z zaproszeniem pierwszego administratora.
 * BREVO_API_KEY jest w testach pusty, więc wysyłka zawsze się nie udaje i panel pokazuje link.
 * Treść udanej wiadomości sprawdza lib/brevo.test.ts.
 */
test.skip(!hasAccount("master_admin") || !hasAccount("admin"), MISSING_ACCOUNT_MESSAGE);
test.use({ storageState: storageStatePath("master_admin") });
test.describe.configure({ mode: "serial" });

const PREFIX = "e2e-zaproszenie";
const MAIN = { name: "E2E Klub Zaproszeń", slug: `${PREFIX}-glowny`, email: `${PREFIX}-glowny@forma.test` };
const ORPHAN_EMAIL = `${PREFIX}-sierota@forma.test`;
const ADMIN_NAME = "Anna Zaproszona";

async function cleanUp(): Promise<void> {
  const db = admin();
  const { data: users, error: usersError } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (usersError) throw usersError;
  for (const user of users.users.filter((entry) => entry.email?.startsWith(PREFIX))) {
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) throw error;
  }
  const { data: clubs, error } = await db.from("clubs").delete().like("slug", `${PREFIX}%`).select("id");
  if (error) throw error;
  const ids = (clubs ?? []).map((club) => club.id);
  if (ids.length > 0) await db.from("audit_logs").delete().in("club_id", ids);
}

test.beforeAll(cleanUp);
test.afterAll(cleanUp);

async function submitClub(page: Page, club: { name: string; slug: string; email: string }): Promise<void> {
  await page.goto("/master-admin");
  await page.getByPlaceholder("Nazwa klubu").fill(club.name);
  await page.getByPlaceholder("slug-klubu").fill(club.slug);
  await page.getByPlaceholder("Imię i nazwisko pierwszego admina").fill(ADMIN_NAME);
  await page.getByPlaceholder("admin@klub.pl").fill(club.email);
  await expect(page.getByText(`Zaproszenie trafi na: ${club.email}`)).toBeVisible();
  await page.getByRole("button", { name: "Utwórz klub i wyślij zaproszenie" }).click();
}

async function countClubs(slug: string): Promise<number> {
  const { count, error } = await admin().from("clubs").select("id", { count: "exact", head: true }).eq("slug", slug);
  if (error) throw error;
  return count ?? 0;
}

function clubRow(page: Page) {
  return page.getByRole("listitem").filter({ hasText: MAIN.slug });
}

function tokenOf(url: string) {
  const params = new URL(url).searchParams;
  const type = params.get("type");
  if (type !== "invite" && type !== "recovery") throw new Error(`Nieznany typ linku: ${type}`);
  return { token_hash: params.get("token_hash") ?? "", type } as const;
}

test("tworzy klub bez hasła, a konto club_admin dostaje club_id i oczekujące zaproszenie", async ({ page }) => {
  await submitClub(page, MAIN);

  const link = page.getByLabel("Link zaproszenia");
  await expect(link).toHaveValue(/\/reset-hasla\?token_hash=.+&type=invite$/);
  await expect(page.getByText(/nie udało się wysłać e-maila/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Wyślij ponownie" })).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);

  const db = admin();
  const { data: club } = await db.from("clubs").select("id, name, is_active").eq("slug", MAIN.slug).single();
  expect(club).toMatchObject({ name: MAIN.name, is_active: true });
  const { data: profile } = await db.from("profiles").select("id, role, club_id, full_name").eq("email", MAIN.email).single();
  expect(profile).toMatchObject({ role: "club_admin", club_id: club?.id, full_name: ADMIN_NAME });
  const { data: settings } = await db.from("club_training_settings").select("program_profile").eq("club_id", club?.id).single();
  expect(settings?.program_profile).toBe("standard");
  const { data: audit } = await db.from("audit_logs").select("actor_role, user_id").eq("record_id", club?.id).eq("club_id", club?.id).single();
  expect(audit?.actor_role).toBe("master_admin");
  expect(audit?.user_id).toBeTruthy();

  await page.reload();
  await expect(clubRow(page)).toContainText("Zaproszenie oczekuje");
  await expect(clubRow(page)).toContainText(MAIN.email);
});

test("lista klubów mieści się na 320 px bez poziomego przewijania", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/master-admin");
  await expect(clubRow(page)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("ponowne wysłanie generuje nowy link i unieważnia poprzedni", async ({ page }) => {
  await page.goto("/master-admin");
  const row = clubRow(page);
  const link = row.getByLabel("Link zaproszenia");

  await row.getByRole("button", { name: "Skopiuj link" }).click();
  await expect(link).toBeVisible();
  const firstUrl = await link.inputValue();

  await row.getByRole("button", { name: "Wyślij zaproszenie ponownie" }).click();
  await expect(link).not.toHaveValue(firstUrl);
  const secondUrl = await link.inputValue();

  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const stale = await anon.auth.verifyOtp(tokenOf(firstUrl));
  expect(stale.error).not.toBeNull();
  const fresh = await anon.auth.verifyOtp(tokenOf(secondUrl));
  expect(fresh.error).toBeNull();
});

test("po otwarciu linku bez ustawienia hasła można zaprosić ponownie, a ustawienie hasła zamyka zaproszenie", async ({ page, browser }) => {
  // Poprzedni test zużył link i potwierdził e-mail, ale hasła nadal nie ma.
  await page.goto("/master-admin");
  const row = clubRow(page);
  await expect(row).toContainText("Zaproszenie oczekuje");
  await row.getByRole("button", { name: "Skopiuj link" }).click();
  const url = await row.getByLabel("Link zaproszenia").inputValue();

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  try {
    const invited = await context.newPage();
    await invited.goto(url);
    await invited.getByPlaceholder("Nowe hasło", { exact: true }).fill(PASSWORD);
    await invited.getByPlaceholder("Powtórz nowe hasło").fill(PASSWORD);
    await invited.getByRole("button", { name: "Zapisz nowe hasło" }).click();
    await expect(invited).toHaveURL(/\/login(\?|$)/);
    await invited.getByRole("textbox", { name: "Adres e-mail" }).fill(MAIN.email);
    await invited.getByRole("textbox", { name: "Hasło klubowe" }).fill(PASSWORD);
    await invited.getByRole("button", { name: "Przejdź do sztabu" }).click();
    await expect(invited).toHaveURL(/\/admin(\?|$)/, { timeout: 20_000 });
  } finally {
    await context.close();
  }

  // Otwarty wcześniej panel nadal ma przycisk, ale serwer odmawia linku do czynnego konta.
  await row.getByRole("button", { name: "Wyślij zaproszenie ponownie" }).click();
  await expect(row.getByText("To zaproszenie zostało już zaakceptowane.")).toBeVisible();

  await page.reload();
  await expect(clubRow(page)).toContainText("Zaproszenie zaakceptowane");
  await expect(clubRow(page).getByRole("button", { name: "Wyślij zaproszenie ponownie" })).toHaveCount(0);
});

test("przełącznik „Klub aktywny” zapisuje status", async ({ page }) => {
  await page.goto("/master-admin");
  const toggle = clubRow(page).getByRole("switch", { name: "Klub aktywny" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  const { data } = await admin().from("clubs").select("is_active").eq("slug", MAIN.slug).single();
  expect(data?.is_active).toBe(false);
});

test("duplikat e-maila daje komunikat, cofa klub i nie rusza istniejącego konta", async ({ page }) => {
  const slug = `${PREFIX}-duplikat`;
  await submitClub(page, { name: "E2E Duplikat", slug, email: ACCOUNTS.coach.email });

  await expect(page.getByText("Konto z tym adresem e-mail już istnieje. Klub nie został utworzony.")).toBeVisible();
  expect(await countClubs(slug)).toBe(0);
  const { data } = await admin().from("profiles").select("role").eq("email", ACCOUNTS.coach.email).single();
  expect(data?.role).toBe("coach");
});

test("zajęty slug daje czytelny komunikat", async ({ page }) => {
  await submitClub(page, { name: "E2E Zajęty", slug: MAIN.slug, email: `${PREFIX}-slug@forma.test` });
  await expect(page.getByText("Klub z tym slugiem już istnieje. Wybierz inny.")).toBeVisible();
});

test("dane wpisane przed załadowaniem skryptów nie znikają z formularza", async ({ page }) => {
  let releaseScripts = () => {};
  const gate = new Promise<void>((resolve) => { releaseScripts = resolve; });
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await gate;
    await route.continue();
  });

  await page.goto("/master-admin", { waitUntil: "commit" });
  const email = `${PREFIX}-hydratacja@forma.test`;
  await page.getByPlaceholder("Nazwa klubu").fill("E2E Hydratacja");
  await page.getByPlaceholder("slug-klubu").fill(MAIN.slug);
  await page.getByPlaceholder("Imię i nazwisko pierwszego admina").fill(ADMIN_NAME);
  await page.getByPlaceholder("admin@klub.pl").fill(email);
  releaseScripts();

  // Podgląd liczy React, więc jego pojawienie się oznacza zakończoną hydratację.
  await expect(page.getByText(`Zaproszenie trafi na: ${email}`)).toBeVisible();
  await expect(page.getByPlaceholder("Nazwa klubu")).toHaveValue("E2E Hydratacja");
  await page.getByRole("button", { name: "Utwórz klub i wyślij zaproszenie" }).click();
  await expect(page.getByText("Klub z tym slugiem już istnieje. Wybierz inny.")).toBeVisible();
});

test("błąd tworzenia konta w Auth cofa klub", async ({ page }) => {
  // Potwierdzone konto Auth bez profilu: klub już powstał, a dopiero Auth odrzuca zaproszenie.
  const { error } = await admin().auth.admin.createUser({ email: ORPHAN_EMAIL, password: PASSWORD, email_confirm: true });
  expect(error).toBeNull();

  const slug = `${PREFIX}-wycofany`;
  await submitClub(page, { name: "E2E Wycofany", slug, email: ORPHAN_EMAIL });
  await expect(page.getByText(/Klub nie został utworzony\./)).toBeVisible();
  expect(await countClubs(slug)).toBe(0);
});

test("akcja odmawia roli innej niż master_admin", async ({ page, browser, baseURL }) => {
  const slug = `${PREFIX}-odmowa`;
  const email = `${PREFIX}-odmowa@forma.test`;

  // Przechwytujemy prawdziwe wywołanie akcji i powtarzamy je z sesją administratora klubu.
  const captured = new Promise<Request>((resolve) => {
    void page.route("**/master-admin*", async (route) => {
      const request = route.request();
      if (request.method() === "POST" && request.headers()["next-action"]) {
        resolve(request);
        await route.abort();
        return;
      }
      await route.continue();
    });
  });
  await submitClub(page, { name: "E2E Odmowa", slug, email });
  const original = await captured;

  const context = await browser.newContext({ storageState: storageStatePath("admin") });
  try {
    const headers = original.headers();
    const response = await context.request.post("/master-admin", {
      headers: {
        accept: "text/x-component",
        "content-type": headers["content-type"],
        "next-action": headers["next-action"],
        origin: baseURL ?? "",
      },
      data: original.postDataBuffer() ?? "",
      maxRedirects: 0,
    });
    expect(await response.text()).toContain("Ta operacja wymaga uprawnień master admina.");
  } finally {
    await context.close();
  }
  expect(await countClubs(slug)).toBe(0);
});
