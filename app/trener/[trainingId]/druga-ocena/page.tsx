import { Suspense } from "react";
import { ReviewEvaluation } from "@/components/coach/review-evaluation";
import { CoachSecondReviewSkeleton } from "@/components/skeletons";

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
    <Suspense fallback={<CoachSecondReviewSkeleton />}>
      <ReviewEvaluationContent paramsPromise={params} />
    </Suspense>
  );
}
