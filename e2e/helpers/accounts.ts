import path from "node:path";

/**
 * Konta testowe — zakłada je scripts/seed-test-users.mjs na lokalnej bazie.
 * Adresy są stałe, hasło pochodzi z E2E_PASSWORD (.env.e2e lokalnie, zmienna w CI).
 */
export type StaffRole = "admin" | "admin2" | "coordinator" | "coach" | "coach2" | "foreign" | "master_admin";

type Account = {
  email: string;
  /** Dokąd aplikacja przekierowuje to konto po zalogowaniu (getHomePathForRole). */
  homePath: string;
};

export const ACCOUNTS: Record<StaffRole, Account> = {
  admin:       { email: "admin@forma.test",       homePath: "/admin" },
  admin2:      { email: "admin2@forma.test",      homePath: "/admin" },
  coordinator: { email: "koordynator@forma.test", homePath: "/koordynator" },
  coach:       { email: "trener@forma.test",      homePath: "/trener" }, // główny trener U10 i U16
  coach2:      { email: "trener2@forma.test",     homePath: "/trener" }, // drugi trener U10
  foreign:     { email: "obcy@forma.test",        homePath: "/trener" }, // trener z innego klubu
  master_admin: { email: "master@forma.test", homePath: "/master-admin" },
};

export const PASSWORD = process.env.E2E_PASSWORD ?? "";

export function hasAccount(role: StaffRole): boolean {
  return PASSWORD.length > 0 && ACCOUNTS[role].email.length > 0;
}

export function storageStatePath(role: StaffRole): string {
  return path.join(__dirname, "..", ".auth", `${role}.json`);
}

export const MISSING_ACCOUNT_MESSAGE =
  "Brak E2E_PASSWORD — uruchom `npm run db:test` i sprawdź .env.e2e.";

/** Stałe ID z supabase/seed.sql i scripts/seed-test-users.mjs. */
export const SEED = {
  clubA: "a0000000-0000-4000-8000-000000000001",
  clubB: "b0000000-0000-4000-8000-000000000001",
  teamU10: "a0000000-0000-4000-8000-000000000201",
  teamU16: "a0000000-0000-4000-8000-000000000202",
  trainingU10Past: "a0000000-0000-4000-8000-000000000401",
  trainingU10Today: "a0000000-0000-4000-8000-000000000402",
  trainingU16Next: "a0000000-0000-4000-8000-000000000403",
  trainingForeign: "b0000000-0000-4000-8000-000000000401",
} as const;
