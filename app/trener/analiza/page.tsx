import { Suspense } from "react";
import { connection } from "next/server";
import { getCoachAnalyticsAction } from "@/app/actions/coach";
import { TeamAnalytics } from "@/components/coach/team-analytics";
import { BackLink } from "@/components/ui/back-link";
import { CoachAnalyticsSkeleton } from "@/components/skeletons";

async function CoachAnalyticsContent() {
  await connection();
  const result = await getCoachAnalyticsAction();

  if (!result.success || !result.data) {
    return (
      <section className="rounded-2xl border-2 border-destructive bg-destructive/10 p-6" role="alert">
        <h1 className="font-heading text-2xl uppercase">Nie można otworzyć analizy</h1>
        <p className="mt-2 text-sm text-destructive">{result.error || "Brak danych."}</p>
      </section>
    );
  }

  return <TeamAnalytics data={result.data} />;
}

export default function CoachAnalyticsPage() {
  return (
    <>
      <BackLink href="/trener" className="mb-4">
        Do jednostek treningowych
      </BackLink>
      <Suspense fallback={<CoachAnalyticsSkeleton />}>
        <CoachAnalyticsContent />
      </Suspense>
    </>
  );
}
