import { Suspense } from "react";
import { connection } from "next/server";
import {
  getSessionPlanForTrainingAction,
  getTrainingSettingsAction,
} from "@/app/actions/session-plans";
import { QuickEvaluation } from "@/components/coach/quick-evaluation";
import { ActionChip } from "@/components/ui/action-chip";

async function EvaluationContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ trainingId: string }>;
}) {
  await connection();
  const [{ trainingId }, settings] = await Promise.all([
    paramsPromise,
    getTrainingSettingsAction(),
  ]);
  const sessionPlansEnabled = settings.success && settings.data.sessionPlansEnabled;
  const planResult = sessionPlansEnabled
    ? await getSessionPlanForTrainingAction(trainingId)
    : null;
  const sessionPlan =
    planResult && planResult.success && planResult.data.plan.id
      ? { planId: planResult.data.plan.id, goal: planResult.data.plan.goal }
      : null;

  return (
    <>
      {sessionPlansEnabled && (
        <div className="mx-auto mb-3 max-w-xl">
          <ActionChip href={`/trener/${trainingId}/konspekt`} className="min-h-10">
            Konspekt
          </ActionChip>
        </div>
      )}
      <QuickEvaluation trainingId={trainingId} sessionPlan={sessionPlan} />
    </>
  );
}

export default function TrainingEvaluationPage({
  params,
}: {
  params: Promise<{ trainingId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-6 font-mono text-xs text-muted-foreground animate-pulse">
          Ładowanie protokołu jednostki…
        </p>
      }
    >
      <EvaluationContent paramsPromise={params} />
    </Suspense>
  );
}