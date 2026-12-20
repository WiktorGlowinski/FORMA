import { test, expect } from "@playwright/test";
import { hasAccount, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";
import { admin, playersOf, resetTraining, signedIn, userId, SEED } from "../helpers/db";

/**
 * Zabezpieczenia na poziomie bazy (RLS), sprawdzane z pominięciem aplikacji.
 *
 * Klucz publiczny jest w kodzie strony, więc zalogowany użytkownik może wysyłać zapytania
 * prosto do Supabase. Blokada w akcji serwerowej nie wystarczy — baza też musi odmówić.
 */

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.describe.configure({ mode: "serial" });

const TRAINING = SEED.trainingU10Today;

const TEMPLATE_NAME = "RLS test template";
const PRIVATE_EXERCISE_TITLE = "RLS private exercise";
const FOREIGN_EXERCISE_TITLE = "RLS foreign exercise";
const CYCLE_FIXTURE = "a0000000-0000-4000-8000-000000000799";
const PUSH_ENDPOINTS = [
  "https://push.example.test/forma-rls-owner",
  "https://push.example.test/forma-rls-forged",
  "https://push.example.test/forma-rls-inactive",
];

async function removePushFixtures(): Promise<void> {
  const { error } = await admin()
    .from("push_subscriptions")
    .delete()
    .in("endpoint", PUSH_ENDPOINTS);
  if (error) throw new Error(`Czyszczenie subskrypcji RLS: ${error.message}`);
}

async function removePlanFixtures(): Promise<void> {
  const db = admin();
  for (const result of [
    await db.from("session_plans").delete().eq("training_id", TRAINING),
    await db.from("session_plans").delete().eq("template_name", TEMPLATE_NAME),
    await db.from("exercises").delete().in("title", [PRIVATE_EXERCISE_TITLE, FOREIGN_EXERCISE_TITLE]),
  ]) {
    if (result.error) throw new Error(`Czyszczenie danych RLS konspektów: ${result.error.message}`);
  }
}

async function createTrainingPlan(status: "draft" | "ready" = "draft"): Promise<string> {
  await removePlanFixtures();
  const coach = await signedIn("coach");
  const { data, error } = await coach
    .from("session_plans")
    .insert({
      club_id: SEED.clubA,
      training_id: TRAINING,
      goal: "Cel testowy",
      status,
      ready_at: status === "ready" ? new Date().toISOString() : null,
    })
    .select("id")
    .single();

  if (error || !data) throw new Error(`Nie udało się utworzyć konspektu testowego: ${error?.message}`);
  return data.id as string;
}

test.afterAll(async () => {
  await resetTraining(TRAINING);
  await removePlanFixtures();
  const { error: settingsError } = await admin()
    .from("club_training_settings")
    .upsert({ club_id: SEED.clubA, program_profile: "pzpn" }, { onConflict: "club_id" });
  if (settingsError) throw new Error(`Odtworzenie ustawień testowych: ${settingsError.message}`);
  const { error: cycleError } = await admin()
    .from("training_cycles")
    .delete()
    .eq("id", CYCLE_FIXTURE)
    .eq("club_id", SEED.clubA);
  if (cycleError) throw new Error(`Czyszczenie cyklu testowego: ${cycleError.message}`);
  await removePushFixtures();
});

test("koordynator nie zapisze oceny bezpośrednio w bazie", async () => {
  await resetTraining(TRAINING);
  const [player] = await playersOf(SEED.teamU10);
  const coordinator = await signedIn("coordinator");

  const { error } = await coordinator.from("evaluations").insert({
    club_id: SEED.clubA,
    training_id: TRAINING,
    player_id: player,
    evaluator_id: await userId("coordinator"),
    is_present: true,
    score: "+",
  });

  const { count } = await admin()
    .from("evaluations")
    .select("id", { count: "exact", head: true })
    .eq("training_id", TRAINING);

  expect(error, "baza przyjęła ocenę od koordynatora").not.toBeNull();
  expect(count).toBe(0);
});

test("koordynator nie zmieni oceny trenera bezpośrednio w bazie", async () => {
  await resetTraining(TRAINING);
  const [player] = await playersOf(SEED.teamU10);
  const lead = await userId("coach");
  await admin().from("evaluations").insert({
    club_id: SEED.clubA, training_id: TRAINING, player_id: player, evaluator_id: lead, is_present: true, score: "+",
  });

  const coordinator = await signedIn("coordinator");
  await coordinator.from("evaluations").update({ score: "-" }).eq("training_id", TRAINING).eq("player_id", player);

  const { data } = await admin().from("evaluations").select("score").eq("training_id", TRAINING).single();
  expect(data?.score).toBe("+");
});

test("trener innego klubu nie odczyta zawodników ani ocen klubu A", async () => {
  const foreign = await signedIn("foreign");

  const players = await foreign.from("players").select("id").eq("club_id", SEED.clubA);
  const trainings = await foreign.from("trainings").select("id").eq("club_id", SEED.clubA);
  const evaluations = await foreign.from("evaluations").select("id").eq("club_id", SEED.clubA);

  expect(players.data ?? []).toHaveLength(0);
  expect(trainings.data ?? []).toHaveLength(0);
  expect(evaluations.data ?? []).toHaveLength(0);
});

test("niezalogowany nie odczyta widoku analitycznego", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  const { data } = await anon.from("v_player_analytics").select("*").limit(1);
  expect(data ?? []).toHaveLength(0);
});

test("drugi trener i koordynator nie zmieniają konspektu treningu", async () => {
  const planId = await createTrainingPlan();
  const secondCoach = await signedIn("coach2");
  const coordinator = await signedIn("coordinator");

  const updateResult = await secondCoach
    .from("session_plans")
    .update({ goal: "Zmiana drugiego trenera" })
    .eq("id", planId)
    .select("id");
  expect(updateResult.error).toBeNull();
  expect(updateResult.data ?? []).toHaveLength(0);

  const saveResult = await secondCoach.rpc("save_session_plan", {
    p_plan: { training_id: TRAINING, goal: "Zmiana przez RPC" },
    p_blocks: [],
  });
  expect(saveResult.error).not.toBeNull();

  const coordinatorUpdate = await coordinator
    .from("session_plans")
    .update({ goal: "Zmiana koordynatora" })
    .eq("id", planId)
    .select("id");
  expect(coordinatorUpdate.error).toBeNull();
  expect(coordinatorUpdate.data ?? []).toHaveLength(0);

  const { data } = await admin()
    .from("session_plans")
    .select("goal")
    .eq("id", planId)
    .single();
  expect(data?.goal).toBe("Cel testowy");
});

test("szablon można zapisać z prywatnym ćwiczeniem innego trenera bez jego ID", async () => {
  await removePlanFixtures();
  const owner = await signedIn("coach");
  const { data: exercise, error: exerciseError } = await owner
    .from("exercises")
    .insert({
      club_id: SEED.clubA,
      title: PRIVATE_EXERCISE_TITLE,
      visibility: "private",
    })
    .select("id")
    .single();
  if (exerciseError || !exercise) throw new Error(`Nie udało się utworzyć ćwiczenia: ${exerciseError?.message}`);

  const secondCoach = await signedIn("coach2");
  const { data: privateExerciseVisibleToAuthor } = await owner
    .from("exercises")
    .select("id")
    .eq("id", exercise.id);
  const { data: privateExerciseVisibleToOther } = await secondCoach
    .from("exercises")
    .select("id")
    .eq("id", exercise.id);
  expect(privateExerciseVisibleToAuthor ?? []).toHaveLength(1);
  expect(privateExerciseVisibleToOther ?? []).toHaveLength(0);

  const { data: templateId, error: saveError } = await secondCoach.rpc("save_session_plan_template", {
    p_plan: { template_name: TEMPLATE_NAME, goal: "Cel szablonu" },
    p_blocks: [{
      part: "wstepna",
      position: 0,
      exercise_id: exercise.id,
      title: PRIVATE_EXERCISE_TITLE,
      duration_min: 10,
    }],
  });
  expect(saveError).toBeNull();
  expect(typeof templateId).toBe("string");

  const { data: updatedTemplateId, error: updateError } = await secondCoach.rpc("save_session_plan_template", {
    p_plan: { id: templateId, template_name: TEMPLATE_NAME, goal: "Zaktualizowany cel" },
    p_blocks: [{
      part: "wstepna",
      position: 0,
      exercise_id: exercise.id,
      title: PRIVATE_EXERCISE_TITLE,
      duration_min: 10,
    }],
  });
  expect(updateError).toBeNull();
  expect(updatedTemplateId).toBe(templateId);

  const { data: blocks, error: blocksError } = await secondCoach
    .from("session_plan_blocks")
    .select("exercise_id, title")
    .eq("plan_id", templateId as string);
  expect(blocksError).toBeNull();
  expect(blocks).toEqual([{ exercise_id: null, title: PRIVATE_EXERCISE_TITLE }]);
});

test("autozapis zachowuje status gotowego konspektu", async () => {
  await createTrainingPlan("ready");
  const coach = await signedIn("coach");

  const { error: saveError } = await coach.rpc("save_session_plan", {
    p_plan: { training_id: TRAINING, goal: "Cel testowy" },
    p_blocks: [{
      part: "wstepna",
      position: 0,
      exercise_id: null,
      title: "Blok gotowego konspektu",
      duration_min: 10,
    }],
  });
  expect(saveError).toBeNull();

  const { data, error } = await admin()
    .from("session_plans")
    .select("status, ready_at")
    .eq("training_id", TRAINING)
    .single();
  expect(error).toBeNull();
  expect(data?.status).toBe("ready");
  expect(data?.ready_at).not.toBeNull();
});

test("drugi administrator aktualizuje ustawienia, a updated_by wskazuje jego konto", async () => {
  const db = admin();
  const { error: cleanupError } = await db
    .from("club_training_settings")
    .delete()
    .eq("club_id", SEED.clubA);
  expect(cleanupError).toBeNull();

  const firstAdmin = await signedIn("admin");
  const { error: insertError } = await firstAdmin
    .from("club_training_settings")
    .insert({ club_id: SEED.clubA, program_profile: "standard" });
  expect(insertError).toBeNull();

  const secondAdmin = await signedIn("admin2");
  const { error: updateError } = await secondAdmin
    .from("club_training_settings")
    .update({ program_profile: "pzpn" })
    .eq("club_id", SEED.clubA);
  expect(updateError).toBeNull();

  const { data, error } = await db
    .from("club_training_settings")
    .select("program_profile, updated_by")
    .eq("club_id", SEED.clubA)
    .single();
  expect(error).toBeNull();
  expect(data?.program_profile).toBe("pzpn");
  expect(data?.updated_by).toBe(await userId("admin2"));
});

test("koordynator nie może zmienić ustawień szkolenia klubu", async () => {
  const coordinator = await signedIn("coordinator");
  const { error, data } = await coordinator
    .from("club_training_settings")
    .update({ program_profile: "standard" })
    .eq("club_id", SEED.clubA)
    .select("club_id");

  expect(error).toBeNull();
  expect(data ?? []).toHaveLength(0);
  const { data: settings } = await admin()
    .from("club_training_settings")
    .select("program_profile")
    .eq("club_id", SEED.clubA)
    .single();
  expect(settings?.program_profile).toBe("pzpn");
});

test("trener innej drużyny nie może zmienić cyklu ani dodać do niego tygodnia", async () => {
  const { error: cycleError } = await admin().from("training_cycles").insert({
    id: CYCLE_FIXTURE,
    club_id: SEED.clubA,
    team_id: SEED.teamU16,
    name: "Cykl do testu RLS",
    starts_on: "2026-12-14",
    ends_on: "2027-01-10",
  });
  expect(cycleError).toBeNull();

  const coach = await signedIn("coach2");
  const { error: updateError, data: updatedCycles } = await coach
    .from("training_cycles")
    .update({ name: "Nieautoryzowana zmiana" })
    .eq("id", CYCLE_FIXTURE)
    .select("id");
  expect(updateError).toBeNull();
  expect(updatedCycles ?? []).toHaveLength(0);

  const { error: weekError } = await coach.from("training_cycle_weeks").insert({
    club_id: SEED.clubA,
    cycle_id: CYCLE_FIXTURE,
    week_start: "2026-12-14",
    theme: "Nieautoryzowany temat",
  });
  expect(weekError).not.toBeNull();

  const { data: cycle } = await admin()
    .from("training_cycles")
    .select("name")
    .eq("id", CYCLE_FIXTURE)
    .single();
  const { data: weeks } = await admin()
    .from("training_cycle_weeks")
    .select("id")
    .eq("cycle_id", CYCLE_FIXTURE);
  expect(cycle?.name).toBe("Cykl do testu RLS");
  expect(weeks ?? []).toHaveLength(0);
});

test("blok nie może używać ćwiczenia z innego klubu", async () => {
  const planId = await createTrainingPlan();
  const { data: exercise, error: exerciseError } = await admin()
    .from("exercises")
    .insert({
      club_id: SEED.clubB,
      title: FOREIGN_EXERCISE_TITLE,
      visibility: "club",
    })
    .select("id")
    .single();
  if (exerciseError || !exercise) throw new Error(`Nie udało się utworzyć ćwiczenia obcego klubu: ${exerciseError?.message}`);

  const coach = await signedIn("coach");
  const { error } = await coach.from("session_plan_blocks").insert({
    club_id: SEED.clubA,
    plan_id: planId,
    part: "wstepna",
    position: 0,
    exercise_id: exercise.id,
    title: "Obce ćwiczenie",
  });
  expect(error).not.toBeNull();
});

test("inny klub nie odczytuje konspektów, bloków ani ćwiczeń klubu A", async () => {
  const planId = await createTrainingPlan();
  const { data: exercise, error: exerciseError } = await admin()
    .from("exercises")
    .insert({
      club_id: SEED.clubA,
      title: FOREIGN_EXERCISE_TITLE,
      visibility: "club",
    })
    .select("id")
    .single();
  if (exerciseError || !exercise) throw new Error(`Nie udało się utworzyć ćwiczenia testowego: ${exerciseError?.message}`);

  const coach = await signedIn("coach");
  const { error: blockError } = await coach.from("session_plan_blocks").insert({
    club_id: SEED.clubA,
    plan_id: planId,
    part: "wstepna",
    position: 0,
    exercise_id: exercise.id,
    title: "Blok klubu A",
  });
  expect(blockError).toBeNull();

  const foreign = await signedIn("foreign");
  const { data: plans } = await foreign
    .from("session_plans")
    .select("id")
    .eq("club_id", SEED.clubA);
  const { data: blocks } = await foreign
    .from("session_plan_blocks")
    .select("id")
    .eq("club_id", SEED.clubA);
  const { data: exercises } = await foreign
    .from("exercises")
    .select("id")
    .eq("club_id", SEED.clubA);

  expect(plans ?? []).toHaveLength(0);
  expect(blocks ?? []).toHaveLength(0);
  expect(exercises ?? []).toHaveLength(0);
});

test("author_id i coach_id nie można podmienić po utworzeniu", async () => {
  const planId = await createTrainingPlan();
  const coach = await signedIn("coach");
  const otherCoachId = await userId("coach2");

  const { error: authorError } = await coach
    .from("session_plans")
    .update({ author_id: otherCoachId })
    .eq("id", planId);
  expect(authorError).not.toBeNull();

  const { error: outcomeInsertError } = await coach.from("session_plan_outcomes").insert({
    plan_id: planId,
    club_id: SEED.clubA,
    goal_outcome: "yes",
  });
  expect(outcomeInsertError).toBeNull();

  const { error: coachError } = await coach
    .from("session_plan_outcomes")
    .update({ coach_id: otherCoachId })
    .eq("plan_id", planId);
  expect(coachError).not.toBeNull();

  const { data } = await admin()
    .from("session_plan_outcomes")
    .select("coach_id")
    .eq("plan_id", planId)
    .single();
  expect(data?.coach_id).toBe(await userId("coach"));
});

test("zapis z 31 blokami nie zmienia konspektu ani jego bloków", async () => {
  const planId = await createTrainingPlan();
  const coach = await signedIn("coach");
  const { error: blockError } = await coach.from("session_plan_blocks").insert({
    club_id: SEED.clubA,
    plan_id: planId,
    part: "wstepna",
    position: 0,
    title: "Blok przed zapisem",
  });
  expect(blockError).toBeNull();

  const blocks = Array.from({ length: 31 }, (_, position) => ({
    part: "wstepna",
    position,
    exercise_id: null,
    title: `Blok ${position}`,
    duration_min: 5,
  }));
  const { error: saveError } = await coach.rpc("save_session_plan", {
    p_plan: { training_id: TRAINING, goal: "Nowy cel" },
    p_blocks: blocks,
  });
  expect(saveError).not.toBeNull();

  const { data: plan } = await admin()
    .from("session_plans")
    .select("goal")
    .eq("id", planId)
    .single();
  const { data: savedBlocks } = await admin()
    .from("session_plan_blocks")
    .select("title")
    .eq("plan_id", planId);
  expect(plan?.goal).toBe("Cel testowy");
  expect(savedBlocks).toEqual([{ title: "Blok przed zapisem" }]);
});

test("subskrypcje push są prywatne, a RPC przypisuje endpoint zalogowanemu użytkownikowi", async () => {
  await removePushFixtures();
  const owner = await signedIn("coach");
  const ownerId = await userId("coach");
  const endpoint = PUSH_ENDPOINTS[0];
  const { error: ownerUpsertError } = await owner.rpc("upsert_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: "test-p256dh",
    p_auth: "test-auth",
    p_user_agent: "Playwright RLS",
  });
  expect(ownerUpsertError).toBeNull();

  const foreign = await signedIn("foreign");
  const { data: hiddenRows, error: readError } = await foreign
    .from("push_subscriptions")
    .select("id")
    .eq("endpoint", endpoint);
  expect(readError).toBeNull();
  expect(hiddenRows ?? []).toHaveLength(0);

  const { data: deletedRows, error: deleteError } = await foreign
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .select("id");
  expect(deleteError).toBeNull();
  expect(deletedRows ?? []).toHaveLength(0);

  const { error: forgedInsertError } = await foreign.from("push_subscriptions").insert({
    user_id: ownerId,
    club_id: SEED.clubA,
    endpoint: PUSH_ENDPOINTS[1],
    p256dh: "test-p256dh",
    auth: "test-auth",
  });
  expect(forgedInsertError).not.toBeNull();

  const { error: transferError } = await foreign.rpc("upsert_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: "transferred-p256dh",
    p_auth: "transferred-auth",
    p_user_agent: "Playwright RLS",
  });
  expect(transferError).toBeNull();

  const { data: transferred, error: transferredError } = await admin()
    .from("push_subscriptions")
    .select("user_id, club_id")
    .eq("endpoint", endpoint)
    .single();
  expect(transferredError).toBeNull();
  expect(transferred).toEqual({ user_id: await userId("foreign"), club_id: SEED.clubB });
});

test("nieaktywne konto nie może zapisać subskrypcji push", async () => {
  await removePushFixtures();
  const coach = await signedIn("coach");
  const coachId = await userId("coach");
  const { error: deactivateError } = await admin()
    .from("profiles")
    .update({ is_active: false })
    .eq("id", coachId);
  if (deactivateError) throw new Error(`Dezaktywacja konta testowego: ${deactivateError.message}`);

  try {
    const { error: upsertError } = await coach.rpc("upsert_push_subscription", {
      p_endpoint: PUSH_ENDPOINTS[2],
      p_p256dh: "test-p256dh",
      p_auth: "test-auth",
      p_user_agent: "Playwright RLS",
    });
    expect(upsertError).not.toBeNull();

    const { data, error } = await admin()
      .from("push_subscriptions")
      .select("id")
      .eq("endpoint", PUSH_ENDPOINTS[2])
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  } finally {
    const { error: restoreError } = await admin()
      .from("profiles")
      .update({ is_active: true })
      .eq("id", coachId);
    if (restoreError) throw new Error(`Przywrócenie konta testowego: ${restoreError.message}`);
  }
});

test("notification_log jest niedostępny dla zalogowanego użytkownika", async () => {
  const coach = await signedIn("coach");
  const { error } = await coach.from("notification_log").select("id").limit(1);
  expect(error).not.toBeNull();
});
