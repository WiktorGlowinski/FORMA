import { expect, test } from "@playwright/test";
import { hasAccount, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";
import { admin, playersOf, SEED, userId } from "../helpers/db";

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.describe.configure({ mode: "serial" });

const CRON_SECRET = "forma-e2e-cron-secret";
const EVALUATE_TRAINING = "a0000000-0000-4000-8000-000000000901";
const EVALUATED_TRAINING = "a0000000-0000-4000-8000-000000000902";
const CONCURRENT_TRAINING = "a0000000-0000-4000-8000-000000000903";
const READINESS_TRAINING = "a0000000-0000-4000-8000-000000000904";
const PREF_OPT_OUT_TRAINING = "a0000000-0000-4000-8000-000000000905";
const WINDOW_2H_TRAINING = "a0000000-0000-4000-8000-000000000906";
const WINDOW_7H_TRAINING = "a0000000-0000-4000-8000-000000000907";
const UPCOMING_TRAINING = "a0000000-0000-4000-8000-000000000911";
const FOLLOWUP_TRAINING = "a0000000-0000-4000-8000-000000000912";
const SURVEY_PREV_TRAINING = "a0000000-0000-4000-8000-000000000913";
const SURVEY_MISSING_TRAINING = "a0000000-0000-4000-8000-000000000914";
const SURVEY_LOW_TRAINING = "a0000000-0000-4000-8000-000000000915";
const COORD_UNEVAL_TRAINING = "a0000000-0000-4000-8000-000000000916";
const COORD_FUTURE_PLAN_TRAINING = "a0000000-0000-4000-8000-000000000917";
const DAILY_LIMIT_TRAINING = "a0000000-0000-4000-8000-000000000918";
const PLAN_TRAINING = "b0000000-0000-4000-8000-000000000902";
const PLAN_LATE_TRAINING = "b0000000-0000-4000-8000-000000000903";
const ENDPOINTS = [
  "https://push.example.test/cron-evaluate",
  "https://push.example.test/cron-coordinator",
  "https://push.example.test/cron-foreign",
];
const TRAINING_IDS = [
  EVALUATE_TRAINING,
  EVALUATED_TRAINING,
  CONCURRENT_TRAINING,
  READINESS_TRAINING,
  PREF_OPT_OUT_TRAINING,
  WINDOW_2H_TRAINING,
  WINDOW_7H_TRAINING,
  UPCOMING_TRAINING,
  FOLLOWUP_TRAINING,
  SURVEY_PREV_TRAINING,
  SURVEY_MISSING_TRAINING,
  SURVEY_LOW_TRAINING,
  COORD_UNEVAL_TRAINING,
  COORD_FUTURE_PLAN_TRAINING,
  DAILY_LIMIT_TRAINING,
  PLAN_TRAINING,
  PLAN_LATE_TRAINING,
];
const DAILY_LIMIT_SEED_KEYS = [
  "daily-limit-seed-1",
  "daily-limit-seed-2",
  "daily-limit-seed-3",
  "daily-limit-seed-4",
];

function isQuietHoursNow(): boolean {
  const time = localTime(new Date());
  return time < "07:30:00" || time > "21:30:00";
}

function getWarsawParts(instant: Date): Record<string, string> {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Warsaw",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instant)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
}

function localDate(instant: Date): string {
  const parts = getWarsawParts(instant);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function localTime(instant: Date): string {
  const parts = getWarsawParts(instant);
  return `${parts.hour}:${parts.minute}:${parts.second}`;
}

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function parseDigestRows(value: unknown): Array<{ user_id: string; missing_count: number }> {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź testowego selektora digestu.");
  return value.map((row: unknown) => {
    if (
      typeof row !== "object"
      || row === null
      || !("user_id" in row)
      || typeof row.user_id !== "string"
      || !("missing_count" in row)
      || typeof row.missing_count !== "number"
    ) {
      throw new Error("Nieprawidłowa odpowiedź testowego selektora digestu.");
    }
    return { user_id: row.user_id, missing_count: row.missing_count };
  });
}

async function addSubscription(userId: string, clubId: string, endpoint: string): Promise<void> {
  const { error } = await admin().from("push_subscriptions").upsert({
    user_id: userId,
    club_id: clubId,
    endpoint,
    p256dh: "test-p256dh",
    auth: "test-auth",
  }, { onConflict: "endpoint" });
  if (error) throw new Error(`Dodanie subskrypcji testowej: ${error.message}`);
}

async function insertTraining(input: {
  id: string;
  clubId: string;
  teamId: string;
  coachId: string;
  date: string;
  startTime: string;
  endTime: string;
  status: "scheduled" | "completed";
  evaluationStatus?: "unrated" | "completed";
}): Promise<void> {
  const { error } = await admin().from("trainings").insert({
    id: input.id,
    club_id: input.clubId,
    team_id: input.teamId,
    lead_coach_id: input.coachId,
    date: input.date,
    start_time: input.startTime,
    end_time: input.endTime,
    status: input.status,
    evaluation_status: input.evaluationStatus ?? "unrated",
  });
  if (error) throw new Error(`Dodanie treningu testowego: ${error.message}`);
}

async function cleanupFixtures(): Promise<void> {
  const db = admin();
  const coachId = await userId("coach");
  const coordinatorId = await userId("coordinator");
  const logRefKeys = [
    ...TRAINING_IDS,
    ...TRAINING_IDS.map((id) => `${id}:2`),
    ...DAILY_LIMIT_SEED_KEYS,
  ];
  for (const result of [
    await db.from("notification_log").delete().in("ref_key", logRefKeys),
    await db.from("notification_log")
      .delete()
      .eq("user_id", coordinatorId)
      .in("kind", ["readiness_digest", "coordinator_daily", "coordinator_weekly"])
      .in("ref_key", [localDate(new Date()), "2026-12-28", "2026-12-29"]),
    await db.from("notification_preferences").delete().in("user_id", [coachId, coordinatorId]),
    await db.from("post_training_surveys").delete().in("training_id", TRAINING_IDS),
    await db.from("evaluations").delete().in("training_id", TRAINING_IDS),
    await db.from("session_plans").delete().in("training_id", TRAINING_IDS),
    await db.from("trainings").delete().in("id", TRAINING_IDS),
    await db.from("push_subscriptions").delete().in("endpoint", ENDPOINTS),
  ]) {
    if (result.error) throw new Error(`Czyszczenie danych cron: ${result.error.message}`);
  }
}

test.beforeAll(async () => {
  await cleanupFixtures();
});

test.afterAll(async () => {
  await cleanupFixtures();
});

test("cron bez sekretu zwraca 401, a GET nie jest obsługiwany", async ({ request }) => {
  const unauthorized = await request.post("/api/cron/notifications");
  expect(unauthorized.status()).toBe(401);

  const get = await request.get("/api/cron/notifications");
  expect(get.status()).toBe(405);
});

test("cron wysyła przypomnienie dla nieocenionego treningu i nie powtarza go", async ({ request }) => {
  test.skip(isQuietHoursNow(), "Poza godzinami wysyłki 07:30–21:30 Europe/Warsaw.");
  const now = new Date();
  const coachId = await userId("coach");
  const end = new Date(now.getTime() - 35 * 60 * 1000);
  await insertTraining({
    id: EVALUATE_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: localDate(end),
    startTime: localTime(new Date(end.getTime() - 60 * 60 * 1000)),
    endTime: localTime(end),
    status: "completed",
  });
  await insertTraining({
    id: EVALUATED_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: localDate(end),
    startTime: localTime(new Date(end.getTime() - 60 * 60 * 1000)),
    endTime: localTime(end),
    status: "completed",
    evaluationStatus: "completed",
  });
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);

  const first = await request.post("/api/cron/notifications", {
    headers: { Authorization: `Bearer ${CRON_SECRET}` },
  });
  expect(first.status()).toBe(200);
  const firstBody = await first.json() as {
    sent: Record<string, number>;
    skippedByDailyLimit: number;
  };
  expect(firstBody.sent.evaluate_reminder).toBe(1);
  expect(firstBody.sent.plan_draft_reminder).toBe(0);

  const second = await request.post("/api/cron/notifications", {
    headers: { Authorization: `Bearer ${CRON_SECRET}` },
  });
  expect(second.status()).toBe(200);

  const { data: logs, error } = await admin()
    .from("notification_log")
    .select("ref_key")
    .eq("kind", "evaluate_reminder")
    .in("ref_key", [EVALUATE_TRAINING, EVALUATED_TRAINING]);
  if (error) throw new Error(`Odczyt logów cron: ${error.message}`);
  expect(logs).toEqual([{ ref_key: EVALUATE_TRAINING }]);
});

test("równoległe uruchomienia rezerwują powiadomienie tylko raz", async ({ request }) => {
  test.skip(isQuietHoursNow(), "Poza godzinami wysyłki 07:30–21:30 Europe/Warsaw.");
  const now = new Date();
  const coachId = await userId("coach");
  const end = new Date(now.getTime() - 35 * 60 * 1000);
  await insertTraining({
    id: CONCURRENT_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: localDate(end),
    startTime: localTime(new Date(end.getTime() - 60 * 60 * 1000)),
    endTime: localTime(end),
    status: "completed",
  });
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);

  const responses = await Promise.all([
    request.post("/api/cron/notifications", {
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
    }),
    request.post("/api/cron/notifications", {
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
    }),
  ]);
  expect(responses.map((response) => response.status())).toEqual([200, 200]);
  const bodies = await Promise.all(responses.map((response) => response.json())) as Array<{
    sent: { evaluate_reminder: number };
  }>;
  expect(bodies.reduce((sum, body) => sum + body.sent.evaluate_reminder, 0)).toBe(1);

  const { data, error } = await admin()
    .from("notification_log")
    .select("id")
    .eq("kind", "evaluate_reminder")
    .eq("ref_key", CONCURRENT_TRAINING);
  if (error) throw new Error(`Odczyt logu równoległego cron: ${error.message}`);
  expect(data).toHaveLength(1);
});

test("selektor konspektów obejmuje klub bez ustawień modułu", async () => {
  const foreignCoachId = await userId("foreign");
  await insertTraining({
    id: PLAN_TRAINING,
    clubId: SEED.clubB,
    teamId: "b0000000-0000-4000-8000-000000000201",
    coachId: foreignCoachId,
    date: addDays(localDate(new Date()), 1),
    startTime: "18:00:00",
    endTime: "19:00:00",
    status: "scheduled",
  });
  await addSubscription(foreignCoachId, SEED.clubB, ENDPOINTS[2]);

  const { data: settings, error: settingsError } = await admin()
    .from("club_training_settings")
    .select("club_id")
    .eq("club_id", SEED.clubB)
    .maybeSingle();
  if (settingsError) throw new Error(`Odczyt ustawień klubu testowego: ${settingsError.message}`);
  expect(settings).toBeNull();

  const { data, error } = await admin().rpc("get_plan_draft_reminder_candidates", {
    p_now: `${localDate(new Date())} 18:05:00`,
  });
  if (error) throw new Error(`Uruchomienie selektora konspektów: ${error.message}`);
  expect(data).toContainEqual(expect.objectContaining({ training_id: PLAN_TRAINING }));
});

test("digest uwzględnia odbyty nieoceniony trening niezależnie od statusu", async () => {
  const coordinatorId = await userId("coordinator");
  const today = localDate(new Date());
  const now = `${today} 19:05:00`;
  const previousDay = addDays(today, -1);
  await addSubscription(coordinatorId, SEED.clubA, ENDPOINTS[1]);

  const { error: logError } = await admin()
    .from("notification_log")
    .delete()
    .eq("user_id", coordinatorId)
    .eq("kind", "readiness_digest")
    .eq("ref_key", today);
  if (logError) throw new Error(`Czyszczenie logu gotowości: ${logError.message}`);

  const { data: before, error: beforeError } = await admin().rpc("get_readiness_digest_candidates", {
    p_now: now,
  });
  if (beforeError) throw new Error(`Pobranie bazowej gotowości: ${beforeError.message}`);

  await insertTraining({
    id: READINESS_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId: await userId("coach"),
    date: previousDay,
    startTime: "17:00:00",
    endTime: "18:00:00",
    status: "scheduled",
  });
  const { data: evaluations, error: evaluationsError } = await admin()
    .from("evaluations")
    .select("id")
    .eq("training_id", READINESS_TRAINING);
  if (evaluationsError) throw new Error(`Sprawdzenie ocen treningu testowego: ${evaluationsError.message}`);
  expect(evaluations).toHaveLength(0);

  const { data: after, error: afterError } = await admin().rpc("get_readiness_digest_candidates", {
    p_now: now,
  });
  if (afterError) throw new Error(`Pobranie gotowości po dodaniu treningu: ${afterError.message}`);

  const beforeCount = parseDigestRows(before)
    .find((row) => row.user_id === coordinatorId)?.missing_count ?? 0;
  const afterCount = parseDigestRows(after)
    .find((row) => row.user_id === coordinatorId)?.missing_count ?? 0;
  expect(afterCount).toBe(beforeCount + 1);
});

test("wyłączenie evaluate_reminder wyklucza trenera z get_evaluate_reminder_candidates", async () => {
  const coachId = await userId("coach");
  const now = new Date();
  const end = new Date(now.getTime() - 40 * 60 * 1000);
  const pNow = `${localDate(now)} ${localTime(now)}`;

  await insertTraining({
    id: PREF_OPT_OUT_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: localDate(end),
    startTime: localTime(new Date(end.getTime() - 60 * 60 * 1000)),
    endTime: localTime(end),
    status: "completed",
  });
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);

  const { error: prefOnError } = await admin()
    .from("notification_preferences")
    .delete()
    .eq("user_id", coachId);
  if (prefOnError) throw new Error(`Czyszczenie preferencji: ${prefOnError.message}`);

  const { data: before, error: beforeError } = await admin().rpc(
    "get_evaluate_reminder_candidates",
    { p_now: pNow },
  );
  if (beforeError) throw new Error(`Selektor ocen przed wyłączeniem: ${beforeError.message}`);
  expect(before).toContainEqual(
    expect.objectContaining({ training_id: PREF_OPT_OUT_TRAINING, user_id: coachId }),
  );

  const { error: prefOffError } = await admin()
    .from("notification_preferences")
    .upsert(
      {
        user_id: coachId,
        evaluate_reminder: false,
        plan_draft_reminder: true,
        readiness_digest: true,
      },
      { onConflict: "user_id" },
    );
  if (prefOffError) throw new Error(`Wyłączenie preferencji oceny: ${prefOffError.message}`);

  const { data: after, error: afterError } = await admin().rpc(
    "get_evaluate_reminder_candidates",
    { p_now: pNow },
  );
  if (afterError) throw new Error(`Selektor ocen po wyłączeniu: ${afterError.message}`);
  expect(after).not.toContainEqual(
    expect.objectContaining({ training_id: PREF_OPT_OUT_TRAINING, user_id: coachId }),
  );
});

test("okna przypomnień: trening 2 h temu jest kandydatem do rezerwacji, a 7 h temu nie", async () => {
  const coachId = await userId("coach");
  const today = localDate(new Date());
  const pNow = `${today} 20:00:00`;

  await insertTraining({
    id: WINDOW_2H_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: today,
    startTime: "17:00:00",
    endTime: "18:00:00",
    status: "completed",
  });
  await insertTraining({
    id: WINDOW_7H_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: today,
    startTime: "12:00:00",
    endTime: "13:00:00",
    status: "completed",
  });
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);

  const { error: prefError } = await admin()
    .from("notification_preferences")
    .delete()
    .eq("user_id", coachId);
  if (prefError) throw new Error(`Czyszczenie preferencji: ${prefError.message}`);

  const { data: before, error: beforeError } = await admin().rpc(
    "get_evaluate_reminder_candidates",
    { p_now: pNow },
  );
  if (beforeError) throw new Error(`Selektor ocen (okno 6 h): ${beforeError.message}`);
  expect(before).toContainEqual(
    expect.objectContaining({ training_id: WINDOW_2H_TRAINING, user_id: coachId }),
  );
  expect(before).not.toContainEqual(
    expect.objectContaining({ training_id: WINDOW_7H_TRAINING, user_id: coachId }),
  );

  const { data: reservationId, error: reserveError } = await admin().rpc(
    "reserve_notification_log",
    {
      p_user_id: coachId,
      p_kind: "evaluate_reminder",
      p_ref_key: WINDOW_2H_TRAINING,
    },
  );
  if (reserveError) throw new Error(`Rezerwacja wpisu w notification_log: ${reserveError.message}`);
  expect(reservationId).toBeTruthy();

  const { data: after, error: afterError } = await admin().rpc(
    "get_evaluate_reminder_candidates",
    { p_now: pNow },
  );
  if (afterError) throw new Error(`Selektor ocen po rezerwacji: ${afterError.message}`);
  expect(after).not.toContainEqual(
    expect.objectContaining({ training_id: WINDOW_2H_TRAINING, user_id: coachId }),
  );
});

test("okna przypomnień: konspekt na jutro o 21:30 jest kandydatem", async () => {
  const foreignCoachId = await userId("foreign");
  const today = localDate(new Date());

  await insertTraining({
    id: PLAN_LATE_TRAINING,
    clubId: SEED.clubB,
    teamId: "b0000000-0000-4000-8000-000000000201",
    coachId: foreignCoachId,
    date: addDays(today, 1),
    startTime: "18:00:00",
    endTime: "19:00:00",
    status: "scheduled",
  });
  await addSubscription(foreignCoachId, SEED.clubB, ENDPOINTS[2]);

  const { data, error } = await admin().rpc("get_plan_draft_reminder_candidates", {
    p_now: `${today} 21:30:00`,
  });
  if (error) throw new Error(`Selektor konspektów o 21:30: ${error.message}`);
  expect(data).toContainEqual(
    expect.objectContaining({ training_id: PLAN_LATE_TRAINING, user_id: foreignCoachId }),
  );
});

test("get_upcoming_training_candidates: okno, poza oknem, preferencja, cisza nocna, rezerwacja", async () => {
  const coachId = await userId("coach");
  const today = localDate(new Date());
  const { error: insertError } = await admin().from("trainings").insert({
    id: UPCOMING_TRAINING,
    club_id: SEED.clubA,
    team_id: SEED.teamU10,
    lead_coach_id: coachId,
    date: today,
    start_time: "18:00:00",
    end_time: "19:30:00",
    location: "Boisko A",
    status: "scheduled",
  });
  if (insertError) throw new Error(`Dodanie treningu upcoming: ${insertError.message}`);
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);
  await admin().from("notification_preferences").delete().eq("user_id", coachId);

  const inWindow = await admin().rpc("get_upcoming_training_candidates", {
    p_now: `${today} 16:30:00`,
  });
  if (inWindow.error) throw inWindow.error;
  expect(inWindow.data).toContainEqual(
    expect.objectContaining({
      training_id: UPCOMING_TRAINING,
      field_name: "Boisko A",
      plan_status: "none",
    }),
  );

  const outsideWindow = await admin().rpc("get_upcoming_training_candidates", {
    p_now: `${today} 14:00:00`,
  });
  if (outsideWindow.error) throw outsideWindow.error;
  expect(outsideWindow.data).not.toContainEqual(
    expect.objectContaining({ training_id: UPCOMING_TRAINING }),
  );

  const quietHours = await admin().rpc("get_upcoming_training_candidates", {
    p_now: `${today} 07:00:00`,
  });
  if (quietHours.error) throw quietHours.error;
  expect(quietHours.data).toEqual([]);

  await admin().from("notification_preferences").upsert(
    { user_id: coachId, upcoming_training: false },
    { onConflict: "user_id" },
  );
  const prefOff = await admin().rpc("get_upcoming_training_candidates", {
    p_now: `${today} 16:30:00`,
  });
  if (prefOff.error) throw prefOff.error;
  expect(prefOff.data).not.toContainEqual(
    expect.objectContaining({ training_id: UPCOMING_TRAINING }),
  );

  await admin().from("notification_preferences").delete().eq("user_id", coachId);
  await admin().rpc("reserve_notification_log", {
    p_user_id: coachId,
    p_kind: "upcoming_training",
    p_ref_key: UPCOMING_TRAINING,
  });
  const reserved = await admin().rpc("get_upcoming_training_candidates", {
    p_now: `${today} 16:30:00`,
  });
  if (reserved.error) throw reserved.error;
  expect(reserved.data).not.toContainEqual(
    expect.objectContaining({ training_id: UPCOMING_TRAINING }),
  );
});

test("get_evaluate_followup_candidates: okno 9:00–12:00, ref_key :2, preferencja, cisza, rezerwacja", async () => {
  const coachId = await userId("coach");
  const today = localDate(new Date());
  const yesterday = addDays(today, -1);
  await insertTraining({
    id: FOLLOWUP_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: yesterday,
    startTime: "17:00:00",
    endTime: "18:30:00",
    status: "completed",
  });
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);
  await admin().from("notification_preferences").delete().eq("user_id", coachId);

  const inWindow = await admin().rpc("get_evaluate_followup_candidates", {
    p_now: `${today} 10:00:00`,
  });
  if (inWindow.error) throw inWindow.error;
  expect(inWindow.data).toContainEqual(
    expect.objectContaining({
      training_id: FOLLOWUP_TRAINING,
      ref_key: `${FOLLOWUP_TRAINING}:2`,
    }),
  );

  const outsideWindow = await admin().rpc("get_evaluate_followup_candidates", {
    p_now: `${today} 13:00:00`,
  });
  if (outsideWindow.error) throw outsideWindow.error;
  expect(outsideWindow.data).toEqual([]);

  const quietHours = await admin().rpc("get_evaluate_followup_candidates", {
    p_now: `${today} 02:00:00`,
  });
  if (quietHours.error) throw quietHours.error;
  expect(quietHours.data).toEqual([]);

  await admin().from("notification_preferences").upsert(
    { user_id: coachId, evaluate_followup: false },
    { onConflict: "user_id" },
  );
  const prefOff = await admin().rpc("get_evaluate_followup_candidates", {
    p_now: `${today} 10:00:00`,
  });
  if (prefOff.error) throw prefOff.error;
  expect(prefOff.data).not.toContainEqual(
    expect.objectContaining({ training_id: FOLLOWUP_TRAINING }),
  );

  await admin().from("notification_preferences").delete().eq("user_id", coachId);
  await admin().rpc("reserve_notification_log", {
    p_user_id: coachId,
    p_kind: "evaluate_followup",
    p_ref_key: `${FOLLOWUP_TRAINING}:2`,
  });
  const reserved = await admin().rpc("get_evaluate_followup_candidates", {
    p_now: `${today} 10:00:00`,
  });
  if (reserved.error) throw reserved.error;
  expect(reserved.data).not.toContainEqual(
    expect.objectContaining({ training_id: FOLLOWUP_TRAINING }),
  );
});

test("get_survey_not_sent_candidates: 1–4 h po ocenie, historia ankiet, preferencja, cisza, rezerwacja", async () => {
  const coachId = await userId("coach");
  const players = await playersOf(SEED.teamU10);
  const playerId = players[0];
  expect(playerId).toBeTruthy();

  const today = localDate(new Date());
  const prevDate = addDays(today, -3);
  const completedAt = new Date().toISOString();

  await insertTraining({
    id: SURVEY_PREV_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: prevDate,
    startTime: "17:00:00",
    endTime: "18:00:00",
    status: "completed",
  });
  await admin().from("post_training_surveys").insert({
    club_id: SEED.clubA,
    training_id: SURVEY_PREV_TRAINING,
    player_id: playerId,
    recipient: "player",
    is_completed: false,
  });

  await insertTraining({
    id: SURVEY_MISSING_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: today,
    startTime: "10:00:00",
    endTime: "11:00:00",
    status: "completed",
    evaluationStatus: "completed",
  });
  await admin().from("evaluations").insert({
    club_id: SEED.clubA,
    training_id: SURVEY_MISSING_TRAINING,
    player_id: playerId,
    evaluator_id: coachId,
    is_present: true,
    score: "+",
    updated_at: completedAt,
  });
  await admin().from("trainings")
    .update({ evaluation_status: "completed" })
    .eq("id", SURVEY_MISSING_TRAINING);

  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);
  await admin().from("notification_preferences").delete().eq("user_id", coachId);

  const twoHoursLater = new Date(Date.parse(completedAt) + 2 * 60 * 60 * 1000);
  const warsawDay = localDate(twoHoursLater);
  const inWindowTs = `${warsawDay} 14:00:00`;
  const targetEvalTime = new Date(`${warsawDay}T12:00:00+01:00`).toISOString();
  await admin().from("evaluations")
    .update({ updated_at: targetEvalTime })
    .eq("training_id", SURVEY_MISSING_TRAINING);

  const inWindow = await admin().rpc("get_survey_not_sent_candidates", {
    p_now: inWindowTs,
  });
  if (inWindow.error) throw inWindow.error;
  expect(inWindow.data).toContainEqual(
    expect.objectContaining({ training_id: SURVEY_MISSING_TRAINING }),
  );

  const outsideWindow = await admin().rpc("get_survey_not_sent_candidates", {
    p_now: `${warsawDay} 18:00:00`,
  });
  if (outsideWindow.error) throw outsideWindow.error;
  expect(outsideWindow.data).not.toContainEqual(
    expect.objectContaining({ training_id: SURVEY_MISSING_TRAINING }),
  );

  const quietHours = await admin().rpc("get_survey_not_sent_candidates", {
    p_now: `${warsawDay} 22:00:00`,
  });
  if (quietHours.error) throw quietHours.error;
  expect(quietHours.data).toEqual([]);

  await admin().from("notification_preferences").upsert(
    { user_id: coachId, survey_not_sent: false },
    { onConflict: "user_id" },
  );
  const prefOff = await admin().rpc("get_survey_not_sent_candidates", {
    p_now: inWindowTs,
  });
  if (prefOff.error) throw prefOff.error;
  expect(prefOff.data).not.toContainEqual(
    expect.objectContaining({ training_id: SURVEY_MISSING_TRAINING }),
  );

  await admin().from("notification_preferences").delete().eq("user_id", coachId);
  await admin().rpc("reserve_notification_log", {
    p_user_id: coachId,
    p_kind: "survey_not_sent",
    p_ref_key: SURVEY_MISSING_TRAINING,
  });
  const reserved = await admin().rpc("get_survey_not_sent_candidates", {
    p_now: inWindowTs,
  });
  if (reserved.error) throw reserved.error;
  expect(reserved.data).not.toContainEqual(
    expect.objectContaining({ training_id: SURVEY_MISSING_TRAINING }),
  );
});

test("get_survey_low_response_candidates: wczorajsze ankiety <50%, 9:00–12:00, cisza, preferencja, rezerwacja", async () => {
  const coachId = await userId("coach");
  const players = await playersOf(SEED.teamU10);
  expect(players.length).toBeGreaterThanOrEqual(3);

  const today = localDate(new Date());
  const yesterday = addDays(today, -1);
  const expiresAt = `${today}T18:00:00+01:00`;

  await insertTraining({
    id: SURVEY_LOW_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: yesterday,
    startTime: "17:00:00",
    endTime: "18:00:00",
    status: "completed",
  });
  await admin().from("post_training_surveys").insert([
    {
      club_id: SEED.clubA,
      training_id: SURVEY_LOW_TRAINING,
      player_id: players[0],
      recipient: "player",
      is_completed: true,
      expires_at: expiresAt,
    },
    {
      club_id: SEED.clubA,
      training_id: SURVEY_LOW_TRAINING,
      player_id: players[1],
      recipient: "player",
      is_completed: false,
      expires_at: expiresAt,
    },
    {
      club_id: SEED.clubA,
      training_id: SURVEY_LOW_TRAINING,
      player_id: players[2],
      recipient: "player",
      is_completed: false,
      expires_at: expiresAt,
    },
  ]);
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);
  await admin().from("notification_preferences").delete().eq("user_id", coachId);

  const inWindow = await admin().rpc("get_survey_low_response_candidates", {
    p_now: `${today} 10:00:00`,
  });
  if (inWindow.error) throw inWindow.error;
  expect(inWindow.data).toContainEqual(
    expect.objectContaining({
      training_id: SURVEY_LOW_TRAINING,
      answered: 1,
      total: 3,
    }),
  );

  const outsideWindow = await admin().rpc("get_survey_low_response_candidates", {
    p_now: `${today} 14:00:00`,
  });
  if (outsideWindow.error) throw outsideWindow.error;
  expect(outsideWindow.data).toEqual([]);

  const quietHours = await admin().rpc("get_survey_low_response_candidates", {
    p_now: `${today} 05:00:00`,
  });
  if (quietHours.error) throw quietHours.error;
  expect(quietHours.data).toEqual([]);

  await admin().from("notification_preferences").upsert(
    { user_id: coachId, survey_low_response: false },
    { onConflict: "user_id" },
  );
  const prefOff = await admin().rpc("get_survey_low_response_candidates", {
    p_now: `${today} 10:00:00`,
  });
  if (prefOff.error) throw prefOff.error;
  expect(prefOff.data).not.toContainEqual(
    expect.objectContaining({ training_id: SURVEY_LOW_TRAINING }),
  );

  await admin().from("notification_preferences").delete().eq("user_id", coachId);
  await admin().rpc("reserve_notification_log", {
    p_user_id: coachId,
    p_kind: "survey_low_response",
    p_ref_key: SURVEY_LOW_TRAINING,
  });
  const reserved = await admin().rpc("get_survey_low_response_candidates", {
    p_now: `${today} 10:00:00`,
  });
  if (reserved.error) throw reserved.error;
  expect(reserved.data).not.toContainEqual(
    expect.objectContaining({ training_id: SURVEY_LOW_TRAINING }),
  );
});

test("get_coordinator_daily_candidates i get_coordinator_weekly_candidates", async () => {
  const coachId = await userId("coach");
  const coordinatorId = await userId("coordinator");
  const monday = "2026-12-28";
  const tuesday = "2026-12-29";

  await insertTraining({
    id: COORD_UNEVAL_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: addDays(monday, -2),
    startTime: "17:00:00",
    endTime: "18:00:00",
    status: "completed",
  });
  await insertTraining({
    id: COORD_FUTURE_PLAN_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: addDays(monday, 2),
    startTime: "17:00:00",
    endTime: "18:00:00",
    status: "scheduled",
  });
  await addSubscription(coordinatorId, SEED.clubA, ENDPOINTS[1]);
  await admin().from("notification_preferences").delete().eq("user_id", coordinatorId);

  const dailyInWindow = await admin().rpc("get_coordinator_daily_candidates", {
    p_now: `${monday} 19:30:00`,
  });
  if (dailyInWindow.error) throw dailyInWindow.error;
  expect(dailyInWindow.data).toContainEqual(
    expect.objectContaining({
      user_id: coordinatorId,
      ref_key: monday,
      signals_count: 0,
    }),
  );

  const dailyOutside = await admin().rpc("get_coordinator_daily_candidates", {
    p_now: `${monday} 15:00:00`,
  });
  if (dailyOutside.error) throw dailyOutside.error;
  expect(dailyOutside.data).toEqual([]);

  const dailyQuiet = await admin().rpc("get_coordinator_daily_candidates", {
    p_now: `${monday} 22:00:00`,
  });
  if (dailyQuiet.error) throw dailyQuiet.error;
  expect(dailyQuiet.data).toEqual([]);

  await admin().from("notification_preferences").upsert(
    {
      user_id: coordinatorId,
      coordinator_daily: false,
      coordinator_weekly: false,
    },
    { onConflict: "user_id" },
  );
  const dailyPrefOff = await admin().rpc("get_coordinator_daily_candidates", {
    p_now: `${monday} 19:30:00`,
  });
  if (dailyPrefOff.error) throw dailyPrefOff.error;
  expect(dailyPrefOff.data).not.toContainEqual(
    expect.objectContaining({ user_id: coordinatorId }),
  );

  const weeklyDefaultOff = await admin().rpc("get_coordinator_weekly_candidates", {
    p_now: `${monday} 09:00:00`,
  });
  if (weeklyDefaultOff.error) throw weeklyDefaultOff.error;
  expect(weeklyDefaultOff.data).not.toContainEqual(
    expect.objectContaining({ user_id: coordinatorId }),
  );

  await admin().from("notification_preferences").upsert(
    { user_id: coordinatorId, coordinator_daily: true, coordinator_weekly: true },
    { onConflict: "user_id" },
  );
  const weeklyMonday = await admin().rpc("get_coordinator_weekly_candidates", {
    p_now: `${monday} 09:00:00`,
  });
  if (weeklyMonday.error) throw weeklyMonday.error;
  expect(weeklyMonday.data).toContainEqual(
    expect.objectContaining({ user_id: coordinatorId, ref_key: monday }),
  );

  const weeklyTuesday = await admin().rpc("get_coordinator_weekly_candidates", {
    p_now: `${tuesday} 09:00:00`,
  });
  if (weeklyTuesday.error) throw weeklyTuesday.error;
  expect(weeklyTuesday.data).toEqual([]);

  const weeklyQuiet = await admin().rpc("get_coordinator_weekly_candidates", {
    p_now: `${monday} 07:00:00`,
  });
  if (weeklyQuiet.error) throw weeklyQuiet.error;
  expect(weeklyQuiet.data).toEqual([]);

  await admin().rpc("reserve_notification_log", {
    p_user_id: coordinatorId,
    p_kind: "coordinator_daily",
    p_ref_key: monday,
  });
  const dailyReserved = await admin().rpc("get_coordinator_daily_candidates", {
    p_now: `${monday} 19:30:00`,
  });
  if (dailyReserved.error) throw dailyReserved.error;
  expect(dailyReserved.data).not.toContainEqual(
    expect.objectContaining({ user_id: coordinatorId }),
  );

  await admin().rpc("reserve_notification_log", {
    p_user_id: coordinatorId,
    p_kind: "coordinator_weekly",
    p_ref_key: monday,
  });
  const weeklyReserved = await admin().rpc("get_coordinator_weekly_candidates", {
    p_now: `${monday} 09:00:00`,
  });
  if (weeklyReserved.error) throw weeklyReserved.error;
  expect(weeklyReserved.data).not.toContainEqual(
    expect.objectContaining({ user_id: coordinatorId }),
  );
});

test("limit 4 wysyłek dziennie w route.ts pomija nadmiar bez rezerwacji", async ({ request }) => {
  test.skip(isQuietHoursNow(), "Poza godzinami wysyłki 07:30–21:30 Europe/Warsaw.");
  const coachId = await userId("coach");
  const now = new Date();
  const end = new Date(now.getTime() - 40 * 60 * 1000);

  await insertTraining({
    id: DAILY_LIMIT_TRAINING,
    clubId: SEED.clubA,
    teamId: SEED.teamU10,
    coachId,
    date: localDate(end),
    startTime: localTime(new Date(end.getTime() - 60 * 60 * 1000)),
    endTime: localTime(end),
    status: "completed",
  });
  await addSubscription(coachId, SEED.clubA, ENDPOINTS[0]);
  await admin().from("notification_preferences").delete().eq("user_id", coachId);
  await admin().from("notification_log").insert(
    DAILY_LIMIT_SEED_KEYS.map((refKey) => ({
      user_id: coachId,
      kind: "evaluate_reminder",
      ref_key: refKey,
      sent_at: now.toISOString(),
    })),
  );

  const response = await request.post("/api/cron/notifications", {
    headers: { Authorization: `Bearer ${CRON_SECRET}` },
  });
  expect(response.status()).toBe(200);
  const body = await response.json() as {
    sent: Record<string, number>;
    skippedByDailyLimit: number;
  };
  expect(body.skippedByDailyLimit).toBeGreaterThanOrEqual(1);

  const { data: logs, error } = await admin()
    .from("notification_log")
    .select("id")
    .eq("kind", "evaluate_reminder")
    .eq("ref_key", DAILY_LIMIT_TRAINING);
  if (error) throw error;
  expect(logs).toHaveLength(0);
});
