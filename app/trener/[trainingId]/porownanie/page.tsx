"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Scale } from "lucide-react";
import { getEvaluationComparisonAction } from "@/app/actions/reviews";
import type { EvaluationComparison } from "@/lib/review-types";
import { EvaluationComparisonView } from "@/components/reviews/evaluation-comparison";

function ComparisonLoadingState() {
  return (
    <div className="mx-auto max-w-4xl py-20 text-center">
      <Loader2 className="mx-auto size-8 animate-spin text-primary" />
      <p className="mt-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">
        Ładowanie porównania ocen...
      </p>
    </div>
  );
}

function ComparisonContent() {
  const params = useParams();
  const trainingId = params?.trainingId as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<EvaluationComparison | null>(null);
  const [training, setTraining] = useState<{
    teamName: string;
    date: string;
    topic: string | null;
    trainingType: string | null;
  } | null>(null);

  useEffect(() => {
    if (!trainingId) return;
    let active = true;

    async function load() {
      const res = await getEvaluationComparisonAction(trainingId);
      if (!active) return;
      if (!res.success || !res.data || !res.training) {
        setError(res.error || "Nie udało się załadować porównania ocen.");
      } else {
        setComparison(res.data);
        setTraining(res.training);
      }
      setLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, [trainingId]);

  if (loading) {
    return <ComparisonLoadingState />;
  }

  if (error || !comparison || !training) {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-12">
        <Link
          href={`/trener/${trainingId}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Wróć do jednostki
        </Link>
        <div className="rounded-2xl border-2 border-amber-500/40 bg-amber-500/10 p-6 text-center">
          <Scale className="mx-auto size-8 text-amber-700" />
          <h1 className="mt-3 font-heading text-xl uppercase">Porównanie niedostępne</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {error || "Brak danych do porównania."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-20">
      <div>
        <Link
          href={`/trener/${trainingId}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Wróć do jednostki
        </Link>
        <p className="mt-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
          Porównanie ocen trenerów
        </p>
      </div>

      <EvaluationComparisonView comparison={comparison} training={training} />
    </div>
  );
}

export default function EvaluationComparisonPage() {
  return (
    <Suspense fallback={<ComparisonLoadingState />}>
      <ComparisonContent />
    </Suspense>
  );
}
