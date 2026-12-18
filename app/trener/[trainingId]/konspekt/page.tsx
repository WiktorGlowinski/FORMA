import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSessionPlanForTrainingAction } from "@/app/actions/session-plans";
import { SessionPlanEditor } from "@/components/session-plans/editor/session-plan-editor";
import { BackLink } from "@/components/ui/back-link";
import { getActiveStaff } from "@/lib/access";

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

  return <SessionPlanEditor data={result.data} />;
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
