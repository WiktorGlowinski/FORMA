import { Suspense } from "react";
import { QuickEvaluation } from "@/components/coach/quick-evaluation";
import { ActionChip } from "@/components/ui/action-chip";

async function EvaluationContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ trainingId: string }>;
}) {
  const { trainingId } = await paramsPromise;
  return (
    <>
      <div className="mx-auto mb-3 max-w-xl">
        <ActionChip href={`/trener/${trainingId}/konspekt`} className="min-h-10">
          Konspekt
        </ActionChip>
      </div>
      <QuickEvaluation trainingId={trainingId} />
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