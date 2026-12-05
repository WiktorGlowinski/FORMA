"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { EvaluationComparison } from "@/lib/review-types";
import { formatTrainingDate } from "@/components/coach/data";
import { cn } from "@/lib/utils";

function ScoreBadge({ score }: { score: "+" | "0" | "-" }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 font-heading text-base font-black",
        score === "+"
          ? "border-emerald-600/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
          : score === "-"
            ? "border-rose-600/40 bg-rose-500/15 text-rose-800 dark:text-rose-300"
            : "border-sky-600/40 bg-sky-500/15 text-sky-800 dark:text-sky-300"
      )}
    >
      {score === "-" ? "−" : score}
    </span>
  );
}

export function EvaluationComparisonView({
  comparison,
  training,
}: {
  comparison: EvaluationComparison;
  training: {
    teamName: string;
    date: string;
    topic: string | null;
    trainingType: string | null;
  };
}) {
  return (
    <div className="space-y-6">
      <header className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-muted-foreground">
          <span className="font-bold uppercase text-foreground">{training.teamName}</span>
          <span>·</span>
          <span>{formatTrainingDate(training.date)}</span>
          {training.trainingType && (
            <>
              <span>·</span>
              <span className="rounded bg-muted px-2 py-0.5 font-bold uppercase text-foreground">
                {training.trainingType}
              </span>
            </>
          )}
        </div>
        <h1 className="font-heading text-2xl uppercase tracking-tight sm:text-3xl">
          {training.topic || "Jednostka treningowa"}
        </h1>
        <p className="text-xs text-muted-foreground">
          Trener prowadzący: <strong className="text-foreground">{comparison.primaryCoach.name}</strong>
          {" · "}
          Drugi trener: <strong className="text-foreground">{comparison.reviewer.name}</strong>
        </p>
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
          <p className="font-mono text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-600" /> Zgodność ocen
          </p>
          <p className="mt-1 font-heading text-4xl font-black">{comparison.agreementPercent}%</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Identyczna ocena u obu trenerów ({comparison.rows.filter((r) => r.level === "same").length} z {comparison.rows.length} zawodników)
          </p>
        </div>

        <div className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
          <p className="font-mono text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 text-rose-600" /> Duże rozbieżności
          </p>
          <p className="mt-1 font-heading text-4xl font-black">{comparison.majorDisagreements}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Liczba par ze skrajną różnicą (+ u jednego, − u drugiego)
          </p>
        </div>
      </section>

      <section className="rounded-2xl border-2 border-foreground/20 bg-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-foreground/15 bg-muted/40 font-mono text-[11px] font-bold uppercase text-muted-foreground">
                <th className="px-4 py-3">Zawodnik</th>
                <th className="px-4 py-3 text-center">Trener prowadzący</th>
                <th className="px-4 py-3 text-center">Drugi trener</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Komentarze</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/80 text-sm">
              {comparison.rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-muted-foreground">
                    Brak wspólnych ocen do porównania.
                  </td>
                </tr>
              ) : (
                comparison.rows.map((row) => (
                  <tr
                    key={row.playerId}
                    className={cn(
                      row.level === "major"
                        ? "bg-rose-500/10"
                        : row.level === "minor"
                          ? "bg-amber-500/10"
                          : ""
                    )}
                  >
                    <td className="px-4 py-3 font-bold text-foreground whitespace-nowrap">
                      {row.playerName}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ScoreBadge score={row.primaryScore} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ScoreBadge score={row.reviewScore} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {row.level === "major" ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-rose-600/30 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-800 dark:text-rose-300">
                          Duża różnica
                        </span>
                      ) : row.level === "minor" ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-600/30 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          Różnica
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-muted-foreground">Zgodna</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground space-y-1 max-w-xs">
                      {row.primaryComment && (
                        <p>
                          <strong className="text-foreground">{comparison.primaryCoach.name}:</strong>{" "}
                          {row.primaryComment}
                        </p>
                      )}
                      {row.reviewComment && (
                        <p>
                          <strong className="text-foreground">{comparison.reviewer.name}:</strong>{" "}
                          {row.reviewComment}
                        </p>
                      )}
                      {!row.primaryComment && !row.reviewComment && <span>—</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
