import { defineConfig, devices } from "@playwright/test";

/**
 * Testy end-to-end FORMY — zawsze na LOKALNEJ bazie (npx supabase start).
 *
 * Projekty:
 *  - public  — strony bez logowania,
 *  - mobile  — część scenariuszy publicznych na telefonie,
 *  - setup   — logowanie każdego konta testowego i zapis sesji do e2e/.auth/,
 *  - staff   — panele sztabu (zaczynają już zalogowane),
 *  - api     — zabezpieczenia bazy (RLS) sprawdzane bez przeglądarki.
 *
 * Przygotowanie bazy:  npm run db:test
 * Uruchomienie testów: npm run test:e2e
 */

// Lokalnie zmienne bierzemy z .env.e2e; w CI ustawia je workflow.
try {
  process.loadEnvFile(".env.e2e");
} catch {
  /* brak pliku — w CI to normalne */
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+/.test(supabaseUrl)) {
  throw new Error(
    `Testy E2E działają tylko na lokalnej bazie. NEXT_PUBLIC_SUPABASE_URL="${supabaseUrl}". Sprawdź .env.e2e.`,
  );
}

// Osobny port, żeby nigdy nie trafić w zwykłe `npm run dev`, które jest podpięte pod produkcję.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;
const isCI = !!process.env.CI;
// Opcjonalnie: zainstalowana przeglądarka zamiast pobranej przez Playwright (np. E2E_BROWSER_CHANNEL=chrome).
const channel = process.env.E2E_BROWSER_CHANNEL || undefined;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  timeout: 30_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL,
    locale: "pl-PL",
    timezoneId: "Europe/Warsaw",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    { name: "public", testMatch: /public\/.*\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel } },
    { name: "mobile", testMatch: /public\/(demo|auth-guard|accessibility)\.spec\.ts/, use: { ...devices["Pixel 7"], channel } },
    { name: "setup", testMatch: /auth\.setup\.ts/, use: { ...devices["Desktop Chrome"], channel } },
    { name: "staff", testMatch: /staff\/.*\.spec\.ts/, dependencies: ["setup"], use: { ...devices["Desktop Chrome"], channel } },
    { name: "api", testMatch: /api\/.*\.spec\.ts/ },
  ],

  webServer: {
    command: isCI ? `npm run build && npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
    url: `${baseURL}/login`,
    reuseExistingServer: !isCI,
    timeout: 180_000,
    stdout: "ignore",
    stderr: "pipe",
    // Zmienne procesu mają pierwszeństwo przed .env.local, więc aplikacja w testach
    // łączy się z lokalną bazą, a usługi zewnętrzne są wyłączone (puste klucze).
    env: {
      NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
      NEXT_PUBLIC_APP_URL: baseURL,
      AI_DRY_RUN: "1",
      GEMINI_API_KEY: "",
      BREVO_API_KEY: "",
      GITHUB_ISSUES_TOKEN: "",
      GITHUB_ISSUES_REPO: "",
      FEEDBACK_EMAIL: "",
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
      VAPID_PRIVATE_KEY: "",
      VAPID_SUBJECT: "",
      PUSH_DRY_RUN: "1",
      CRON_SECRET: "forma-e2e-cron-secret",
    },
  },
});
