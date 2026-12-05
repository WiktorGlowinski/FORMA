import { Suspense } from "react";
import { ReviewEvaluation } from "@/components/coach/review-evaluation";

async function ReviewEvaluationContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ trainingId: string }>;
}) {
  const { trainingId } = await paramsPromise;
  return <ReviewEvaluation trainingId={trainingId} />;
}

export default function TrainingReviewPage({
  params,
}: {
  params: Promise<{ trainingId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-6 font-mono text-xs text-muted-foreground animate-pulse">
          Ładowanie oceny drugiego trenera…
        </p>
      }
    >
      <ReviewEvaluationContent paramsPromise={params} />
    </Suspense>
  );
}
