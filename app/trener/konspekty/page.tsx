import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { listCoachSessionPlansAction } from "@/app/actions/session-plans";
import { CoachSessionPlansList } from "@/components/coach/session-plans-list";
import { BackLink } from "@/components/ui/back-link";
import { getActiveStaff } from "@/lib/access";

async function CoachSessionPlansContent() {
  await connection();
  const staff = await getActiveStaff();
  if (!staff) redirect("/login");

  const result = await listCoachSessionPlansAction();

  if (!result.success) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink href="/trener">Do jednostek treningowych</BackLink>
        <section
          className="print-card rounded-2xl border-2 border-destructive/40 bg-card p-6"
          role="alert"
        >
          <h1 className="font-heading text-2xl uppercase text-destructive">
            Nie można otworzyć konspektów
          </h1>
          <p className="mt-2 font-mono text-sm text-muted-foreground">
            {result.error}
          </p>
        </section>
      </div>
    );
  }

  return <CoachSessionPlansList plans={result.data} />;
}

export default function CoachSessionPlansPage() {
  return (
    <Suspense
      fallback={
        <section className="mx-auto max-w-5xl rounded-2xl border-2 border-foreground/20 bg-card p-6 text-sm text-muted-foreground animate-pulse">
          Ładowanie konspektów…
        </section>
      }
    >
      <CoachSessionPlansContent />
    </Suspense>
  );
}
