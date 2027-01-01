import { expect, test } from "@playwright/test";
import { admin, SEED, userId } from "../helpers/db";
import { hasAccount, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";

test.skip(!hasAccount("coach") || !hasAccount("master_admin"), MISSING_ACCOUNT_MESSAGE);
test.describe.configure({ mode: "serial" });

const TRAINING_ID = "c5000000-0000-4000-8000-000000000001";
const PLAYER_TEAM_ID = "c6000000-0000-4000-8000-000000000001";
const PLAYER_TIMESTAMP_ID = "c6000000-0000-4000-8000-000000000002";
const PLAYER_SURVEY_ID = "c6000000-0000-4000-8000-000000000003";
const EVALUATION_ID = "c7000000-0000-4000-8000-000000000001";
const SESSION_PLAN_ID = "c8000000-0000-4000-8000-000000000001";
const SURVEY_ID = "c9000000-0000-4000-8000-000000000001";
const PLAYER_IDS = [PLAYER_TEAM_ID, PLAYER_TIMESTAMP_ID, PLAYER_SURVEY_ID];

function expectNoError(error: { message: string } | null, operation: string): void {
  if (error) throw new Error(`${operation}: ${error.message}`);
}

async function removeFixtures(): Promise<void> {
  const db = admin();
  const { data: histories, error: historyQueryError } = await db
    .from("player_team_history")
    .select("id")
    .in("player_id", PLAYER_IDS);
  expectNoError(historyQueryError, "Odczyt historii testowej");

  const cleanupResults = [
    await db.from("post_training_surveys").delete().eq("id", SURVEY_ID),
    await db.from("evaluations").delete().eq("id", EVALUATION_ID),
    await db.from("session_plans").delete().eq("id", SESSION_PLAN_ID),
    await db.from("player_team_history").delete().in("player_id", PLAYER_IDS),
    await db.from("players").delete().in("id", PLAYER_IDS),
    await db.from("trainings").delete().eq("id", TRAINING_ID),
  ];
  for (const result of cleanupResults) expectNoError(result.error, "Czyszczenie danych testowych audytu");

  const recordIds = [
    TRAINING_ID,
    ...PLAYER_IDS,
    EVALUATION_ID,
    SESSION_PLAN_ID,
    SURVEY_ID,
    ...(histories ?? []).map((history) => history.id),
  ];
  const { error: logCleanupError } = await db.from("audit_logs").delete().in("record_id", recordIds);
  expectNoError(logCleanupError, "Czyszczenie wpisów testowych audytu");
}

test.beforeAll(async () => {
  await removeFixtures();
  const coachId = await userId("coach");
  const trainingResult = await admin().from("trainings").insert({
    id: TRAINING_ID,
    club_id: SEED.clubA,
    team_id: SEED.teamU10,
    lead_coach_id: coachId,
    date: new Date().toISOString().slice(0, 10),
    start_time: "17:00",
    end_time: "18:30",
    topic: "Test audytu",
    status: "scheduled",
  });
  expectNoError(trainingResult.error, "Tworzenie treningu audytowego");

  const playerResults = await admin().from("players").insert([
    {
      id: PLAYER_TEAM_ID,
      club_id: SEED.clubA,
      current_team_id: SEED.teamU10,
      first_name: "Audyt",
      last_name: "Zmiana",
      birth_year: 2015,
      parent_email: "audit-parent@example.test",
      parent_phone: "555100100",
    },
    {
      id: PLAYER_TIMESTAMP_ID,
      club_id: SEED.clubA,
      current_team_id: SEED.teamU10,
      first_name: "Audyt",
      last_name: "Czas",
      birth_year: 2015,
    },
    {
      id: PLAYER_SURVEY_ID,
      club_id: SEED.clubA,
      current_team_id: SEED.teamU10,
      first_name: "Audyt",
      last_name: "Ankieta",
      birth_year: 2015,
    },
  ]);
  expectNoError(playerResults.error, "Tworzenie zawodników audytowych");
});

test.afterAll(removeFixtures);

test("aktualizacja oceny tworzy dokładnie jeden wpis UPDATE", async () => {
  const coachId = await userId("coach");
  const insertResult = await admin().from("evaluations").insert({
    id: EVALUATION_ID,
    club_id: SEED.clubA,
    training_id: TRAINING_ID,
    player_id: PLAYER_TEAM_ID,
    evaluator_id: coachId,
    is_present: true,
    score: "+",
  });
  expectNoError(insertResult.error, "Tworzenie oceny testowej");

  const updateResult = await admin()
    .from("evaluations")
    .update({ score: "-" })
    .eq("id", EVALUATION_ID)
    .eq("club_id", SEED.clubA);
  expectNoError(updateResult.error, "Aktualizacja oceny testowej");

  const { data, error } = await admin()
    .from("audit_logs")
    .select("action")
    .eq("table_name", "evaluations")
    .eq("record_id", EVALUATION_ID);
  expectNoError(error, "Odczyt audytu oceny");
  expect(data?.filter((row) => row.action === "UPDATE")).toHaveLength(1);
  expect(data).toHaveLength(2);
});

test("zmiana drużyny zapisuje changed_fields, a dane kontaktowe są redagowane", async () => {
  const { error: updateError } = await admin()
    .from("players")
    .update({
      current_team_id: SEED.teamU16,
      parent_email: "audyt-zmieniony@example.test",
      parent_phone: "555100101",
    })
    .eq("id", PLAYER_TEAM_ID);
  expectNoError(updateError, "Zmiana drużyny testowa");

  const { data, error } = await admin()
    .from("audit_logs")
    .select("changed_fields, old_data, new_data")
    .eq("table_name", "players")
    .eq("record_id", PLAYER_TEAM_ID)
    .eq("action", "UPDATE")
    .single();
  expectNoError(error, "Odczyt audytu zmiany drużyny");
  expect(data?.changed_fields).toContain("current_team_id");
  expect(data?.old_data).toMatchObject({ parent_email: "[zmieniono]", parent_phone: "[zmieniono]" });
  expect(data?.new_data).toMatchObject({ parent_email: "[zmieniono]", parent_phone: "[zmieniono]" });
});

test("aktualizacja samego updated_at nie tworzy wpisu", async () => {
  const { error: updateError } = await admin()
    .from("players")
    .update({ updated_at: "2001-01-01T00:00:00.000Z" })
    .eq("id", PLAYER_TIMESTAMP_ID);
  expectNoError(updateError, "Aktualizacja znacznika czasu testowa");

  const { data, error } = await admin()
    .from("audit_logs")
    .select("id")
    .eq("table_name", "players")
    .eq("record_id", PLAYER_TIMESTAMP_ID)
    .eq("action", "UPDATE");
  expectNoError(error, "Sprawdzenie pominięcia updated_at");
  expect(data).toHaveLength(0);
});

test("audyt ankiety nie zapisuje odpowiedzi ani tokenu", async () => {
  const insertResult = await admin().from("post_training_surveys").insert({
    id: SURVEY_ID,
    club_id: SEED.clubA,
    training_id: TRAINING_ID,
    player_id: PLAYER_SURVEY_ID,
    token: "c9000000-0000-4000-8000-000000000002",
    recipient: "parent",
    fatigue: 5,
    mood: 2,
    enjoyment: 4,
    belonging: 3,
    satisfaction: 1,
    feedback_note: "Wartość, która nie może trafić do audytu",
  });
  expectNoError(insertResult.error, "Zapis ankiety testowej");

  const { data, error } = await admin()
    .from("audit_logs")
    .select("new_data")
    .eq("table_name", "post_training_surveys")
    .eq("record_id", SURVEY_ID)
    .eq("action", "INSERT")
    .single();
  expectNoError(error, "Odczyt audytu ankiety");
  expect(data?.new_data).toMatchObject({
    fatigue: "[zmieniono]",
    mood: "[zmieniono]",
    enjoyment: "[zmieniono]",
    belonging: "[zmieniono]",
    satisfaction: "[zmieniono]",
    feedback_note: "[zmieniono]",
    token: "[zmieniono]",
  });
  expect(JSON.stringify(data?.new_data)).not.toContain("Wartość, która nie może trafić do audytu");
});

test("profil master admina bez club_id można zapisać i audytować", async () => {
  const db = admin();
  const masterId = await userId("master_admin");
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("full_name, club_id")
    .eq("id", masterId)
    .single();
  expectNoError(profileError, "Odczyt profilu master admina");
  expect(profile?.club_id).toBeNull();

  const changedName = "Master Admin Audyt Testowy";
  try {
    const { error: updateError } = await db
      .from("profiles")
      .update({ full_name: changedName })
      .eq("id", masterId);
    expectNoError(updateError, "Aktualizacja profilu master admina");

    const { data: auditRow, error: auditError } = await db
      .from("audit_logs")
      .select("club_id, changed_fields, new_data")
      .eq("table_name", "profiles")
      .eq("record_id", masterId)
      .eq("action", "UPDATE")
      .contains("new_data", { full_name: changedName })
      .single();
    expectNoError(auditError, "Odczyt audytu profilu master admina");
    expect(auditRow?.club_id).toBeNull();
    expect(auditRow?.changed_fields).toContain("full_name");
  } finally {
    const restoreResult = await db.from("profiles").update({ full_name: profile?.full_name }).eq("id", masterId);
    expectNoError(restoreResult.error, "Przywrócenie profilu master admina");
    for (const column of ["new_data", "old_data"] as const) {
      const { error: cleanupError } = await db
        .from("audit_logs")
        .delete()
        .eq("table_name", "profiles")
        .eq("record_id", masterId)
        .contains(column, { full_name: changedName });
      expectNoError(cleanupError, "Czyszczenie audytu profilu testowego");
    }
  }
});

test("autozapis zmian konspektu poza statusem nie tworzy wpisu UPDATE", async () => {
  const { error: insertError } = await admin().from("session_plans").insert({
    id: SESSION_PLAN_ID,
    club_id: SEED.clubA,
    training_id: TRAINING_ID,
    team_id: SEED.teamU10,
    goal: "Cel bez zmian",
    notes: "Notatka początkowa",
    status: "draft",
  });
  expectNoError(insertError, "Tworzenie konspektu testowego");

  const { error: updateError } = await admin()
    .from("session_plans")
    .update({ notes: "Zapis autozapisu" })
    .eq("id", SESSION_PLAN_ID);
  expectNoError(updateError, "Autozapis konspektu testowego");

  const { data, error } = await admin()
    .from("audit_logs")
    .select("id")
    .eq("table_name", "session_plans")
    .eq("record_id", SESSION_PLAN_ID)
    .eq("action", "UPDATE");
  expectNoError(error, "Sprawdzenie audytu autozapisu");
  expect(data).toHaveLength(0);
});
