import { expect, test } from "@playwright/test";
import { hasAccount, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";
import { admin, SEED, userId } from "../helpers/db";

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
  PLAN_TRAINING,
  PLAN_LATE_TRAINING,
];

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
  for (const result of [
    await db.from("notification_log").delete().in("ref_key", TRAINING_IDS),
    await db.from("notification_log")
      .delete()
      .eq("user_id", coordinatorId)
      .eq("kind", "readiness_digest")
      .eq("ref_key", localDate(new Date())),
    await db.from("notification_preferences").delete().eq("user_id", coachId),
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
    sent: {
      evaluate_reminder: number;
      plan_draft_reminder: number;
      readiness_digest: number;
    };
  };
  expect(firstBody).toEqual({
    sent: {
      evaluate_reminder: 1,
      plan_draft_reminder: 0,
      readiness_digest: 0,
    },
  });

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
