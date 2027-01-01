// FORMA: konta testowe dla LOKALNEJ bazy Supabase.
// Uruchom po `npx supabase db reset`:
//   node --env-file=.env.e2e scripts/seed-test-users.mjs
//
// Zakłada konta w Auth, profile z rolami, przypisania do drużyn i treningi.
// Odmawia działania, jeśli adres Supabase nie jest lokalny.

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.E2E_PASSWORD;

if (!url || !anonKey || !serviceKey || !password) {
  console.error("Brak NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY lub E2E_PASSWORD w .env.e2e");
  process.exit(1);
}
const host = new URL(url).hostname;
if (!["127.0.0.1", "localhost"].includes(host)) {
  console.error(`STOP: ${url} nie jest lokalną bazą. Ten skrypt działa tylko na supabase start.`);
  process.exit(1);
}

if (!serviceKey.startsWith("eyJ")) {
  console.error("SUPABASE_SERVICE_ROLE_KEY musi być kluczem JWT (zaczyna się od eyJ), nie sb_secret_...");
  console.error("Weź wartość SERVICE_ROLE_KEY z `npx supabase status -o env`.");
  process.exit(1);
}

const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const CLUB_A = "a0000000-0000-4000-8000-000000000001";
const CLUB_B = "b0000000-0000-4000-8000-000000000001";
const TEAM_U10 = "a0000000-0000-4000-8000-000000000201";
const TEAM_U16 = "a0000000-0000-4000-8000-000000000202";
const TEAM_B = "b0000000-0000-4000-8000-000000000201";

// Klucz = nazwa używana później w testach Playwright
const USERS = {
  admin:       { email: "admin@forma.test",       full_name: "Admin Testowy",       role: "club_admin",  club_id: CLUB_A },
  admin2:      { email: "admin2@forma.test",      full_name: "Drugi Admin Testowy", role: "club_admin",  club_id: CLUB_A },
  coordinator: { email: "koordynator@forma.test", full_name: "Koordynator Testowy", role: "coordinator", club_id: CLUB_A },
  coach:       { email: "trener@forma.test",      full_name: "Trener Prowadzący",   role: "coach",       club_id: CLUB_A },
  coach2:      { email: "trener2@forma.test",     full_name: "Trener Drugi",        role: "coach",       club_id: CLUB_A },
  foreign:     { email: "obcy@forma.test",        full_name: "Trener Obcy",         role: "coach",       club_id: CLUB_B },
  master_admin: { email: "master@forma.test",      full_name: "Master Admin Testowy", role: "master_admin", club_id: null },
};

function must(result, what) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

async function ensureUser({ email }) {
  const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (!created.error) return created.data.user.id;

  // Konto już istnieje (skrypt uruchomiony drugi raz bez db reset): odszukaj i ustaw hasło
  const list = must(await db.auth.admin.listUsers({ perPage: 1000 }), "listUsers");
  const existing = list.users.find((u) => u.email === email);
  if (!existing) throw new Error(`createUser ${email}: ${created.error.message}`);
  must(await db.auth.admin.updateUserById(existing.id, { password }), `updateUser ${email}`);
  return existing.id;
}

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

const ids = {};
for (const [key, u] of Object.entries(USERS)) {
  ids[key] = await ensureUser(u);
  must(
    await db.from("profiles").upsert({
      id: ids[key], email: u.email, full_name: u.full_name, role: u.role, club_id: u.club_id, is_active: true,
    }),
    `profil ${u.email}`,
  );
}

// Przypisania do drużyn (koordynator też przez team_coaches, tak jak w aplikacji)
must(await db.from("team_coaches").delete().in("club_id", [CLUB_A, CLUB_B]), "czyszczenie team_coaches");
must(
  await db.from("team_coaches").insert([
    { club_id: CLUB_A, team_id: TEAM_U10, coach_id: ids.coach,       is_primary: true },
    { club_id: CLUB_A, team_id: TEAM_U16, coach_id: ids.coach,       is_primary: true },
    { club_id: CLUB_A, team_id: TEAM_U10, coach_id: ids.coach2,      is_primary: false },
    { club_id: CLUB_A, team_id: TEAM_U10, coach_id: ids.coordinator, is_primary: false },
    { club_id: CLUB_B, team_id: TEAM_B,   coach_id: ids.foreign,     is_primary: true },
  ]),
  "team_coaches",
);

// Seed SQL działa przed utworzeniem kont Auth; prywatne ćwiczenie przypisujemy trenerowi po zalogowaniu.
const coachClient = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
must(
  await coachClient.auth.signInWithPassword({
    email: USERS.coach.email,
    password,
  }),
  "logowanie trenera do przygotowania prywatnego ćwiczenia",
);
must(
  await db
    .from("exercises")
    .delete()
    .eq("id", "a0000000-0000-4000-8000-000000000504")
    .eq("club_id", CLUB_A),
  "usunięcie roboczego prywatnego ćwiczenia",
);
must(
  await coachClient.from("exercises").insert({
    id: "a0000000-0000-4000-8000-000000000504",
    club_id: CLUB_A,
    title: "Prywatne ćwiczenie trenera",
    description: "Ćwiczenie widoczne wyłącznie dla autora.",
    default_duration_min: 12,
    age_groups: ["U10"],
    themes: ["trening indywidualny"],
    visibility: "private",
  }),
  "prywatne ćwiczenie trenera",
);

// Treningi: stałe ID, żeby testy mogły wchodzić prosto na /trener/<id>
const T = {
  u10Past:  "a0000000-0000-4000-8000-000000000401", // ukończony wczoraj, do oceny przez 2 trenerów
  u10Today: "a0000000-0000-4000-8000-000000000402", // zaplanowany dziś
  u16Next:  "a0000000-0000-4000-8000-000000000403", // zaplanowany jutro
  foreign:  "b0000000-0000-4000-8000-000000000401", // trening obcego klubu
};
must(
  await db.from("trainings").upsert([
    { id: T.u10Past,  club_id: CLUB_A, team_id: TEAM_U10, lead_coach_id: ids.coach,   date: day(-1), start_time: "17:00", end_time: "18:30", topic: "Prowadzenie piłki", status: "completed", survey_enabled: true, planned_rpe: 3 },
    { id: T.u10Today, club_id: CLUB_A, team_id: TEAM_U10, lead_coach_id: ids.coach,   date: day(0),  start_time: "17:00", end_time: "18:30", topic: "Podania",           status: "scheduled", survey_enabled: true, planned_rpe: 2 },
    { id: T.u16Next,  club_id: CLUB_A, team_id: TEAM_U16, lead_coach_id: ids.coach,   date: day(1),  start_time: "18:00", end_time: "19:30", topic: "Pressing",          status: "scheduled", survey_enabled: true, planned_rpe: 4 },
    { id: T.foreign,  club_id: CLUB_B, team_id: TEAM_B,   lead_coach_id: ids.foreign, date: day(-1), start_time: "16:00", end_time: "17:30", topic: "Tajny trening",     status: "completed", survey_enabled: false, planned_rpe: null },
  ]),
  "trainings",
);

// Drugi trener jako recenzent wczorajszego treningu U10
must(
  await db.from("training_reviewers").upsert(
    { club_id: CLUB_A, training_id: T.u10Past, reviewer_id: ids.coach2 },
    { onConflict: "training_id,reviewer_id" },
  ),
  "training_reviewers",
);

console.log("Gotowe. Konta testowe (hasło z E2E_PASSWORD):");
for (const [key, u] of Object.entries(USERS)) console.log(`  ${key.padEnd(12)} ${u.email.padEnd(24)} ${u.role}`);