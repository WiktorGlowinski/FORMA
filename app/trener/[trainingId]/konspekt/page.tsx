import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import {
  getSessionPlanForTrainingAction,
  getSessionPlanOutcomeAction,
} from "@/app/actions/session-plans";
import { SessionPlanEditor } from "@/components/session-plans/editor/session-plan-editor";
import { PlanOutcomeCard } from "@/components/session-plans/plan-outcome-card";
import { BackLink } from "@/components/ui/back-link";
import { getActiveStaff } from "@/lib/access";
import { hasValidAiConsent } from "@/lib/assistant/consent";
import { createClient } from "@/lib/supabase-server";
import { AI_CONSENT_REQUIRED } from "@/lib/ai/config";

async function SessionPlanContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ trainingId: string }>;
}) {
  await connection();
  const staff = await getActiveStaff();
  if (!staff) redirect("/login");

  const { trainingId } = await paramsPromise;
  const result = await getSessionPlanForTrainingAction(trainingId);

  if (!result.success) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink href={`/trener/${trainingId}`}>Wróć do jednostki</BackLink>
        <section className="print-card rounded-md border-2 border-destructive/40 bg-card p-5">
          <h1 className="font-heading text-2xl uppercase text-destructive">Brak dostępu do konspektu</h1>
          <p className="mt-2 font-mono text-sm text-muted-foreground">{result.error}</p>
        </section>
      </div>
    );
  }

  const planId = result.data.plan.id ?? null;
  const showPostTraining = result.data.summary !== null && planId !== null;
  const outcomeResult =
    showPostTraining && planId ? await getSessionPlanOutcomeAction(planId) : null;
  const initialOutcome =
    outcomeResult && outcomeResult.success
      ? outcomeResult.data.outcome
      : result.data.summary?.goalOutcome ?? null;
  const initialNote =
    outcomeResult && outcomeResult.success ? outcomeResult.data.note : null;

  const supabase = await createClient();
  const { data: consentProfile } = await supabase
    .from("profiles")
    .select("ai_consent_decision, ai_consent_version, ai_consent_at")
    .eq("id", staff.user.id)
    .maybeSingle();
  const hasAiConsent = hasValidAiConsent(consentProfile, AI_CONSENT_REQUIRED);

  return (
    <div className="space-y-6">
      <SessionPlanEditor data={result.data} hasAiConsent={hasAiConsent} />
      {showPostTraining && planId && (
        <div className="mx-auto max-w-3xl pb-8">
          <PlanOutcomeCard
            planId={planId}
            goal={result.data.plan.goal}
            initialOutcome={initialOutcome}
            initialNote={initialNote}
            canEdit={result.data.canEdit}
            heading="Po treningu"
          />
        </div>
      )}
    </div>
  );
}

export default function TrainingSessionPlanPage({
  params,
}: {
  params: Promise<{ trainingId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-6 font-mono text-xs text-muted-foreground animate-pulse">
          Ładowanie konspektu…
        </p>
      }
    >
      <SessionPlanContent paramsPromise={params} />
    </Suspense>
  );
}
