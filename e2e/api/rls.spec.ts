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

test.afterAll(() => resetTraining(TRAINING));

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
