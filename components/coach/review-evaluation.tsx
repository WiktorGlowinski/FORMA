"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Loader2, Scale } from "lucide-react";
import { TinderCard } from "@/components/coach/tinder-card";
import { formatTrainingDate, type EvaluationScore } from "@/components/coach/data";
import {
  startTrainingReviewAction,
  getTrainingReviewDataAction,
  saveReviewMarkAction,
  completeTrainingReviewAction,
  type ReviewPlayer,
} from "@/app/actions/reviews";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ReviewEvaluation({ trainingId }: { trainingId: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [training, setTraining] = useState<{
    id: string;
    teamName: string;
    date: string;
    startTime: string;
    endTime: string;
    place: string;
    topic: string | null;
    trainingType: string | null;
  } | null>(null);
  const [players, setPlayers] = useState<ReviewPlayer[]>([]);
  const [marks, setMarks] = useState<Record<string, EvaluationScore>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const startRes = await startTrainingReviewAction(trainingId);
      if (!active) return;
      if (!startRes.success) {
        setError(startRes.error || "Brak uprawnień do oceny jako drugi trener.");
        setLoading(false);
        return;
      }

      const res = await getTrainingReviewDataAction(trainingId);
      if (!active) return;
      if (!res.success || !res.training) {
        setError(res.error || "Nie udało się załadować danych do oceny.");
        setLoading(false);
        return;
      }

      setTraining(res.training);
      const list = res.players || [];
      setPlayers(list);
      setMarks(res.initialMarks || {});
      setNotes(res.initialNotes || {});
      setIsCompleted(Boolean(res.isCompleted));

      const firstUnratedIdx = list.findIndex((p) => !(res.initialMarks || {})[p.id]);
      setCurrentIndex(firstUnratedIdx >= 0 ? firstUnratedIdx : 0);
      setLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, [trainingId]);

  const currentPlayer = players[currentIndex];
  const ratedCount = players.filter((p) => Boolean(marks[p.id])).length;
  const allRated = players.length > 0 && ratedCount === players.length;

  async function handleScore(score: EvaluationScore) {
    if (!currentPlayer || isCompleted || saving) return;
    setActionError(null);
    setSaving(true);

    const comment = notes[currentPlayer.id] || "";
    const prevScore = marks[currentPlayer.id];
    setMarks((prev) => ({ ...prev, [currentPlayer.id]: score }));

    const res = await saveReviewMarkAction(trainingId, currentPlayer.id, score, comment);
    setSaving(false);

    if (!res.success) {
      setMarks((prev) => {
        const next = { ...prev };
        if (prevScore) next[currentPlayer.id] = prevScore;
        else delete next[currentPlayer.id];
        return next;
      });
      setActionError(res.error || "Nie udało się zapisać oceny.");
      return;
    }

    if (currentIndex < players.length - 1) {
      setCurrentIndex((i) => i + 1);
    }
  }

  async function handleSaveNote() {
    if (!currentPlayer || isCompleted || saving) return;
    const score = marks[currentPlayer.id];
    if (!score) return;
    setSaving(true);
    setActionError(null);
    const res = await saveReviewMarkAction(
      trainingId,
      currentPlayer.id,
      score,
      notes[currentPlayer.id] || ""
    );
    setSaving(false);
    if (!res.success) {
      setActionError(res.error || "Nie udało się zapisać komentarza.");
    }
  }

  async function handleComplete() {
    if (isCompleted || completing || !allRated) return;
    setCompleting(true);
    setActionError(null);
    const res = await completeTrainingReviewAction(trainingId);
    setCompleting(false);
    if (!res.success) {
      setActionError(res.error || "Nie udało się zakończyć oceny.");
      return;
    }
    setConfirmCompleteOpen(false);
    setIsCompleted(true);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-xl py-20 text-center">
        <Loader2 className="mx-auto size-8 animate-spin text-primary" />
        <p className="mt-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">
          Przygotowuję panel drugiego trenera...
        </p>
      </div>
    );
  }

  if (error || !training) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-12">
        <Link
          href="/trener"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Wróć do listy treningów
        </Link>
        <div className="rounded-2xl border-2 border-destructive/40 bg-destructive/10 p-6 text-center">
          <h1 className="font-heading text-lg uppercase text-destructive">Brak dostępu</h1>
          <p className="mt-1 text-xs text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-5 pb-20">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/trener"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Treningi
        </Link>
        <span className="rounded-md bg-primary/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
          Ocena drugiego trenera
        </span>
      </div>

      <header className="rounded-2xl border-2 border-foreground/20 bg-card p-4 shadow-sm space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-muted-foreground">
          <span className="font-bold uppercase text-foreground">{training.teamName}</span>
          <span>·</span>
          <span>{formatTrainingDate(training.date)}</span>
          {training.trainingType && (
            <>
              <span>·</span>
              <span className="rounded bg-muted px-1.5 py-0.5 font-bold uppercase text-foreground">
                {training.trainingType}
              </span>
            </>
          )}
        </div>
        <h1 className="font-heading text-xl uppercase tracking-tight">
          {training.topic || "Jednostka treningowa"}
        </h1>
        <p className="font-mono text-xs text-muted-foreground">
          Oceniono: <strong className="text-foreground">{ratedCount} / {players.length}</strong> obecnych zawodników
        </p>
      </header>

      {!isCompleted && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs font-medium text-foreground">
          Oceniasz niezależnie. Oceny trenera prowadzącego zobaczysz po zakończeniu.
        </div>
      )}

      {isCompleted && (
        <div className="rounded-2xl border-2 border-emerald-600/40 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Twoja ocena została zakończona
              </p>
              <p className="text-xs text-muted-foreground">
                Oceny są zablokowane i gotowe do porównania z trenerem prowadzącym.
              </p>
            </div>
          </div>
          <Link
            href={`/trener/${trainingId}/porownanie`}
            className={cn(
              buttonVariants({ size: "sm" }),
              "shrink-0 font-bold uppercase tracking-wider"
            )}
          >
            <Scale className="size-3.5 mr-1.5" /> Porównaj oceny
          </Link>
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive">
          {actionError}
        </div>
      )}

      {players.length === 0 ? (
        <div className="rounded-2xl border-2 border-foreground/15 bg-card p-8 text-center">
          <p className="font-heading text-base uppercase">Brak obecnych zawodników</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Trener prowadzący nie oznaczył jeszcze obecności zawodników na tej jednostce.
          </p>
        </div>
      ) : (
        <>
          <TinderCard
            key={currentPlayer.id}
            player={{
              firstName: currentPlayer.firstName,
              lastName: currentPlayer.lastName,
              jerseyNumber: currentPlayer.jerseyNumber ?? 0,
              role: "Zawodnik",
              avatarUrl: currentPlayer.avatarUrl,
              isGuest: currentPlayer.isGuest,
            }}
            index={currentIndex}
            total={players.length}
            currentMark={
              marks[currentPlayer.id]
                ? { type: "score", score: marks[currentPlayer.id] }
                : undefined
            }
            disabled={isCompleted || saving}
            allowAbsence={false}
            onSwipeLeft={() => handleScore("-")}
            onSwipeUp={() => handleScore("0")}
            onSwipeRight={() => handleScore("+")}
          />

          <div className="grid grid-cols-3 gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={isCompleted || saving}
              onClick={() => handleScore("-")}
              className={cn(
                "h-14 border-2 font-heading text-lg font-black",
                marks[currentPlayer.id] === "-" && "border-minus bg-minus/15 text-minus"
              )}
            >
              − Słabiej
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isCompleted || saving}
              onClick={() => handleScore("0")}
              className={cn(
                "h-14 border-2 font-heading text-lg font-black",
                marks[currentPlayer.id] === "0" && "border-zero bg-zero/15 text-zero"
              )}
            >
              0 Typowo
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isCompleted || saving}
              onClick={() => handleScore("+")}
              className={cn(
                "h-14 border-2 font-heading text-lg font-black",
                marks[currentPlayer.id] === "+" && "border-plus bg-plus/15 text-plus"
              )}
            >
              + Powyżej
            </Button>
          </div>

          <div className="rounded-2xl border-2 border-foreground/15 bg-card p-4 space-y-2">
            <label htmlFor="review-comment" className="font-mono text-xs font-bold uppercase text-muted-foreground">
              Komentarz (opcjonalnie)
            </label>
            <textarea
              id="review-comment"
              rows={2}
              maxLength={2000}
              disabled={isCompleted}
              value={notes[currentPlayer.id] || ""}
              onChange={(e) =>
                setNotes((prev) => ({ ...prev, [currentPlayer.id]: e.target.value }))
              }
              onBlur={handleSaveNote}
              placeholder="Krótka obserwacja dla porównania po treningu..."
              className="w-full resize-y rounded-xl border-2 border-foreground/15 bg-background px-3 py-2 text-sm outline-none focus:border-foreground disabled:opacity-60"
            />
          </div>

          {!isCompleted && allRated && confirmCompleteOpen && (
            <div className="rounded-2xl border-2 border-primary/40 bg-primary/5 p-4 space-y-3">
              <p className="text-xs font-medium text-foreground">
                Czy na pewno chcesz zakończyć swoją ocenę? Po zatwierdzeniu nie będzie można już zmienić wystawionych ocen.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  disabled={completing}
                  onClick={handleComplete}
                  className="font-bold uppercase tracking-wider"
                >
                  {completing ? "Zapisywanie..." : "Tak, zakończ ocenę"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={completing}
                  onClick={() => setConfirmCompleteOpen(false)}
                >
                  Anuluj
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft className="size-4 mr-1" /> Poprzedni
            </Button>

            {!isCompleted && allRated && !confirmCompleteOpen && (
              <Button
                type="button"
                disabled={completing}
                onClick={() => setConfirmCompleteOpen(true)}
                className="font-bold uppercase tracking-wider shadow-[2px_2px_0_0_var(--foreground)]"
              >
                Zakończ moją ocenę
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              disabled={currentIndex >= players.length - 1}
              onClick={() => setCurrentIndex((i) => Math.min(players.length - 1, i + 1))}
            >
              Następny <ChevronRight className="size-4 ml-1" />
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
