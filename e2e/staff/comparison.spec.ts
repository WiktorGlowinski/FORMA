import { test, expect, type Browser } from "@playwright/test";
import { storageStatePath, hasAccount, MISSING_ACCOUNT_MESSAGE, type StaffRole } from "../helpers/accounts";
import { admin, playersOf, resetTraining, userId, SEED } from "../helpers/db";

/**
 * Porównanie ocen dwóch trenerów (/trener/<id>/porownanie).
 *
 * Regresja: commit b2dbcb8 przełączył odczyty w getEvaluationComparisonAction na klienta sesji.
 * RLS na training_reviewers i evaluation_reviews nie obejmuje trenera prowadzącego, więc
 * prowadzący dostawał „Porównanie niedostępne”, choć obaj trenerzy zakończyli ocenę.
 */

test.skip(!hasAccount("coach"), MISSING_ACCOUNT_MESSAGE);
test.describe.configure({ mode: "serial" });

const TRAINING = SEED.trainingU10Past;
const comparisonUrl = `/trener/${TRAINING}/porownanie`;

test.beforeAll(async () => {
  await resetTraining(TRAINING);
  const db = admin();
  const [lead, second] = await Promise.all([userId("coach"), userId("coach2")]);
  const players = await playersOf(SEED.teamU10);
  const leadScores = ["+", "0", "-", "+"] as const;
  const secondScores = ["+", "0", "+", "-"] as const; // dwie zgodne, dwie rozbieżne

  const evals = players.map((playerId, i) => ({
    club_id: SEED.clubA, training_id: TRAINING, player_id: playerId,
    evaluator_id: lead, is_present: true, score: leadScores[i % 4],
  }));
  const reviews = players.map((playerId, i) => ({
    club_id: SEED.clubA, training_id: TRAINING, player_id: playerId,
    reviewer_id: second, score: secondScores[i % 4],
  }));

  const evalsResult = await db.from("evaluations").insert(evals);
  if (evalsResult.error) throw new Error(`evaluations: ${evalsResult.error.message}`);
  const reviewsResult = await db.from("evaluation_reviews").insert(reviews);
  if (reviewsResult.error) throw new Error(`evaluation_reviews: ${reviewsResult.error.message}`);
  const { error } = await db
    .from("training_reviewers")
    .update({ completed_at: new Date().toISOString() })
    .eq("training_id", TRAINING)
    .eq("reviewer_id", second);
  if (error) throw new Error(`training_reviewers: ${error.message}`);
});

async function openAs(browser: Browser, role: StaffRole) {
  const context = await browser.newContext({ storageState: storageStatePath(role) });
  const page = await context.newPage();
  await page.goto(comparisonUrl);
  return { page, close: () => context.close() };
}

for (const role of ["coach2", "coach", "coordinator"] as const) {
  const who = { coach2: "drugi trener", coach: "trener prowadzący", coordinator: "koordynator drużyny" }[role];

  test(`${who} widzi porównanie, gdy obaj trenerzy zakończyli ocenę`, async ({ browser }) => {
    const { page, close } = await openAs(browser, role);

    await expect(page.getByRole("heading", { name: "Porównanie niedostępne" })).toHaveCount(0);
    const coaches = page.getByText(/Trener prowadzący:/);
    await expect(coaches).toContainText("Trener Prowadzący");
    await expect(coaches).toContainText("Trener Drugi");
    await expect(page.getByText("50%")).toBeVisible(); // 2 z 4 ocen zgodne

    await close();
  });
}

test("trener innego klubu nie zobaczy porównania", async ({ browser }) => {
  const { page, close } = await openAs(browser, "foreign");
  await expect(page.getByRole("heading", { name: "Porównanie niedostępne" })).toBeVisible();
  await expect(page.getByText(/Trener prowadzący:/)).toHaveCount(0);
  await close();
});