"use client";

import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, Hand, Minus, RotateCcw, UserX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ABSENCE_REASONS,
  DEMO_PLAYERS,
  playerName,
  type AbsenceReason,
  type EvaluationScore,
} from "@/components/landing/copy";
import { INJURY_KINDS, type InjuryKind } from "@/components/coach/data";
import { InjuryIcon } from "@/components/coach/injury-icon";
import { TinderCard } from "@/components/coach/tinder-card";
import { cn } from "@/lib/utils";

type DemoMark =
  | { type: "score"; score: EvaluationScore }
  | { type: "absence"; reason: Exclude<AbsenceReason, "injury"> }
  | { type: "absence"; reason: "injury"; injury: InjuryKind };

/**
 * Demo szybkiej oceny na stronie publicznej. Działa tak jak ekran trenera:
 * karta zawodnika przesuwana w bok (jak w aplikacjach randkowych), bez zapisu na serwerze.
 */
export function EvalDemo() {
  const [index, setIndex] = useState(0);
  const [marks, setMarks] = useState<Record<string, DemoMark>>({});
  const [absenceOpen, setAbsenceOpen] = useState(false);
  const [injuryOpen, setInjuryOpen] = useState(false);

  const total = DEMO_PLAYERS.length;
  const done = DEMO_PLAYERS.filter((player) => marks[player.id]).length;
  const player = DEMO_PLAYERS[index];
  const finished = index >= total;

  function commit(mark: DemoMark) {
    if (!player) return;
    setMarks((current) => ({ ...current, [player.id]: mark }));
    setAbsenceOpen(false);
    setInjuryOpen(false);
    setIndex((current) => Math.min(current + 1, total));
  }

  function goTo(next: number) {
    setAbsenceOpen(false);
    setInjuryOpen(false);
    setIndex(next);
  }

  return (
    <div className="mx-auto max-w-xl overflow-hidden rounded-xl border-2 border-foreground/20 bg-card shadow-sm">
      <div className="mow-stripes flex items-center justify-between gap-3 px-4 py-2.5 text-chalk">
        <p className="text-xs font-medium tracking-wider uppercase">U14 · środa · 17:30–18:45</p>
        <p className="font-mono text-xs font-bold tabular-nums">
          {done} z {total} ocenionych
        </p>
      </div>
      <div
        className="h-1.5 bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label="Postęp próby oceny"
      >
        <div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${(done / total) * 100}%` }} />
      </div>

      {finished || !player ? (
        <Summary
          marks={marks}
          onEdit={goTo}
          onReset={() => {
            setMarks({});
            goTo(0);
          }}
        />
      ) : (
        <div className="relative p-3 sm:p-5">
          <SwipeLegend />

          <TinderCard
            key={player.id}
            player={player}
            index={index}
            total={total}
            currentMark={marks[player.id]}
            hint={index === 0 && done === 0}
            onSwipeLeft={() => commit({ type: "score", score: "-" })}
            onSwipeRight={() => commit({ type: "score", score: "+" })}
            onSwipeUp={() => commit({ type: "score", score: "0" })}
            onSwipeDown={() => {
              setInjuryOpen(false);
              setAbsenceOpen(true);
            }}
          />

          {index === 0 && done === 0 && (
            <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
              <Hand className="size-4 shrink-0 text-primary" />
              Przeciągnij kartę palcem lub myszką. Na komputerze działają też strzałki.
            </p>
          )}

          <div className="mt-4 flex flex-col items-center gap-2.5">
            <div className="flex w-full items-center justify-center gap-3">
              <ScoreButton score="-" onClick={() => commit({ type: "score", score: "-" })} />
              <ScoreButton score="0" onClick={() => commit({ type: "score", score: "0" })} />
              <ScoreButton score="+" onClick={() => commit({ type: "score", score: "+" })} />
            </div>

            <div className="flex w-full items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 px-3 text-xs"
                disabled={index === 0}
                onClick={() => goTo(Math.max(0, index - 1))}
              >
                <ChevronLeft className="size-4" />
                Cofnij
              </Button>
              <button
                type="button"
                onClick={() => {
                  setInjuryOpen(false);
                  setAbsenceOpen(true);
                }}
                className={cn(
                  "flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border-2 text-xs font-semibold transition active:scale-95",
                  marks[player.id]?.type === "absence"
                    ? "border-foreground bg-secondary font-bold"
                    : "border-foreground/20 bg-background hover:bg-muted",
                )}
              >
                <UserX className="size-4" />
                Nieobecność / Kontuzja (↓)
              </button>
              {done === total && (
                <Button type="button" variant="secondary" size="sm" className="h-10 px-3 text-xs font-bold" onClick={() => goTo(total)}>
                  Koniec
                </Button>
              )}
            </div>
          </div>

          {absenceOpen && (
            <AbsenceSheet
              playerLabel={`${playerName(player)} (#${player.jerseyNumber})`}
              injuryOpen={injuryOpen}
              onReason={(reason) => {
                if (reason === "injury") {
                  setInjuryOpen(true);
                  return;
                }
                commit({ type: "absence", reason });
              }}
              onInjury={(injury) => commit({ type: "absence", reason: "injury", injury })}
              onBackToReasons={() => setInjuryOpen(false)}
              onClose={() => {
                setAbsenceOpen(false);
                setInjuryOpen(false);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function SwipeLegend() {
  return (
    <div className="mb-3 flex items-center justify-between rounded-lg border border-foreground/10 bg-muted/40 px-3 py-1.5 font-mono text-[11px] font-semibold tracking-tight text-muted-foreground">
      <span className="flex items-center gap-1 text-minus">
        <ArrowLeft className="size-3" /> Słabiej
      </span>
      <span className="flex items-center gap-1 text-zero">
        <ArrowUp className="size-3" /> Typowo
      </span>
      <span className="flex items-center gap-1 text-plus">
        Powyżej <ArrowRight className="size-3" />
      </span>
      <span className="flex items-center gap-1 text-foreground">
        Uraz <ArrowDown className="size-3" />
      </span>
    </div>
  );
}

const SCORE_BUTTONS: Record<EvaluationScore, { label: string; aria: string; className: string }> = {
  "-": {
    label: "Słabiej",
    aria: "Ocena: Słabiej (−)",
    className: "score-minus-button border-minus/50 bg-minus/10 text-minus",
  },
  "0": {
    label: "Typowo",
    aria: "Ocena: Typowo (0)",
    className: "score-zero-button border-zero/60 bg-zero/15 text-foreground",
  },
  "+": {
    label: "Powyżej",
    aria: "Ocena: Powyżej (+)",
    className: "score-plus-button border-plus/50 bg-plus/10 text-plus",
  },
};

function ScoreButton({ score, onClick }: { score: EvaluationScore; onClick: () => void }) {
  const config = SCORE_BUTTONS[score];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={config.aria}
      className={cn(
        "flex h-14 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 font-heading text-xl font-bold shadow-[2px_2px_0_0_var(--foreground)] transition-transform active:scale-95",
        config.className,
      )}
    >
      {score === "-" ? <Minus className="size-5 stroke-[3]" /> : <span className="text-2xl leading-none">{score}</span>}
      <span>{config.label}</span>
    </button>
  );
}

/** Wybór powodu nieobecności i rodzaju kontuzji, jak w panelu trenera (tu w obrębie demo). */
function AbsenceSheet({
  playerLabel,
  injuryOpen,
  onReason,
  onInjury,
  onBackToReasons,
  onClose,
}: {
  playerLabel: string;
  injuryOpen: boolean;
  onReason: (reason: AbsenceReason) => void;
  onInjury: (injury: InjuryKind) => void;
  onBackToReasons: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Status obecności"
      className="step-in absolute inset-0 z-20 flex flex-col overflow-y-auto bg-background/98 p-4 backdrop-blur-md sm:p-6"
    >
      <div className="flex items-start justify-between border-b pb-3">
        <div>
          <span className="text-xs font-bold tracking-widest text-primary uppercase">Status obecności</span>
          <h3 className="font-heading text-2xl tracking-tight">{playerLabel}</h3>
          <p className="mt-1 text-xs text-muted-foreground">Nieobecność nie zaniża średniej ocen (nie jest minusem).</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zamknij wybór nieobecności"
          className="rounded-full border-2 border-foreground/20 p-2 hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>

      {!injuryOpen ? (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Powód nieobecności">
          {ABSENCE_REASONS.map((reason) => (
            <button
              key={reason.id}
              type="button"
              onClick={() => onReason(reason.id)}
              className={cn(
                "flex flex-col items-start rounded-xl border-2 p-3 text-left transition duration-150 active:scale-[0.98]",
                reason.id === "injury"
                  ? "border-destructive/60 bg-destructive/5 hover:border-destructive hover:bg-destructive/10"
                  : "border-foreground/20 bg-card hover:border-foreground hover:bg-secondary",
              )}
            >
              <span className="font-heading text-lg tracking-wide">{reason.label}</span>
              <span className="text-xs text-muted-foreground">
                {reason.id === "injury" ? "Wybierzesz rodzaj urazu" : "Bez oceny minus, zero, plus"}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-4" role="group" aria-label="Rodzaj kontuzji">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-destructive uppercase">Rodzaj kontuzji:</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onBackToReasons}
              className="min-h-10 w-full sm:w-auto"
            >
              <ArrowLeft className="size-3.5" />
              Inny powód
            </Button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {INJURY_KINDS.map((kind) => (
              <button
                key={kind.id}
                type="button"
                onClick={() => onInjury(kind.id)}
                className="flex flex-col items-center rounded-xl border-2 border-foreground/20 bg-card p-3 text-center transition duration-150 hover:border-destructive hover:bg-destructive/10 active:scale-[0.98]"
              >
                <InjuryIcon kind={kind.id} className="size-7 text-destructive" />
                <span className="mt-1.5 font-heading text-base leading-tight">{kind.label}</span>
                <span className="mt-0.5 text-[11px] text-muted-foreground">{kind.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Summary({
  marks,
  onEdit,
  onReset,
}: {
  marks: Record<string, DemoMark>;
  onEdit: (index: number) => void;
  onReset: () => void;
}) {
  return (
    <div className="step-in px-4 py-6 sm:px-8 sm:py-8">
      <p className="text-sm font-medium tracking-[0.16em] text-primary uppercase">Próba zamknięta</p>
      <h3 className="mt-2 font-heading text-4xl tracking-tight">Wszyscy mają status.</h3>
      <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
        To tylko pokaz na tej stronie. Po odświeżeniu znika. Kontuzja ma rodzaj i ikonę, tak jak w panelu trenera.
      </p>
      <ul className="mt-6 divide-y divide-border rounded-md border-2 border-foreground/15">
        {DEMO_PLAYERS.map((player, playerIndex) => {
          const mark = marks[player.id];
          const injury = mark?.type === "absence" && mark.reason === "injury" ? mark.injury : undefined;
          return (
            <li key={player.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  <span className="mr-2 text-muted-foreground tabular-nums">{player.jerseyNumber}</span>
                  {playerName(player)}
                </p>
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  {injury ? <InjuryIcon kind={injury} className="size-4 shrink-0 text-foreground" /> : null}
                  <span>{mark ? demoMarkLabel(mark) : "Brak oceny. To nie jest zero."}</span>
                </p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(playerIndex)}>
                Popraw
              </Button>
            </li>
          );
        })}
      </ul>
      <Button type="button" variant="outline" size="lg" className="mt-6 h-11 px-4" onClick={onReset}>
        <RotateCcw />
        Zacznij próbę od nowa
      </Button>
    </div>
  );
}

function demoMarkLabel(mark: DemoMark) {
  if (mark.type === "score") {
    if (mark.score === "-") return "Słabiej niż zwykle";
    if (mark.score === "0") return "Typowy poziom";
    return "Powyżej siebie";
  }
  if (mark.reason === "injury") {
    const kind = INJURY_KINDS.find((item) => item.id === mark.injury);
    return kind ? `Nieobecny · Kontuzja · ${kind.label}` : "Nieobecny · Kontuzja";
  }
  const reason = ABSENCE_REASONS.find((item) => item.id === mark.reason);
  return `Nieobecny · ${reason?.label ?? "bez powodu"}`;
}