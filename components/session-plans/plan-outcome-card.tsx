"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  getSessionPlanOutcomeAction,
  saveSessionPlanOutcomeAction,
} from "@/app/actions/session-plans";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error-message";
import type { SessionPlanOutcome } from "@/lib/session-plan-types";

interface PlanOutcomeCardProps {
  planId: string;
  goal: string | null;
  initialOutcome?: SessionPlanOutcome | null;
  initialNote?: string | null;
  canEdit: boolean;
  heading?: string;
}

const OUTCOME_OPTIONS: readonly {
  value: SessionPlanOutcome;
  label: string;
  activeClass: string;
}[] = [
  {
    value: "yes",
    label: "Tak",
    activeClass: "border-foreground bg-plus/20 text-foreground shadow-[2px_2px_0_0_var(--foreground)]",
  },
  {
    value: "partly",
    label: "Częściowo",
    activeClass: "border-foreground bg-zero/20 text-foreground shadow-[2px_2px_0_0_var(--foreground)]",
  },
  {
    value: "no",
    label: "Nie",
    activeClass: "border-foreground bg-minus/20 text-foreground shadow-[2px_2px_0_0_var(--foreground)]",
  },
];

export function PlanOutcomeCard({
  planId,
  goal,
  initialOutcome,
  initialNote,
  canEdit,
  heading = "Cel konspektu osiągnięty?",
}: PlanOutcomeCardProps) {
  const hasInitial = initialOutcome !== undefined || initialNote !== undefined;
  const [outcome, setOutcome] = useState<SessionPlanOutcome | null>(
    initialOutcome ?? null
  );
  const [note, setNote] = useState(initialNote ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(Boolean(initialOutcome));
  const [editing, setEditing] = useState(!initialOutcome);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hasInitial) return;
    let cancelled = false;
    void getSessionPlanOutcomeAction(planId).then((result) => {
      if (cancelled || !result.success) return;
      if (result.data.outcome) {
        setOutcome(result.data.outcome);
        setSaved(true);
        setEditing(false);
      }
      if (result.data.note) setNote(result.data.note);
    });
    return () => {
      cancelled = true;
    };
  }, [hasInitial, planId]);

  const outcomeLabel =
    OUTCOME_OPTIONS.find((option) => option.value === outcome)?.label ?? null;

  async function handleSave() {
    if (!canEdit || !outcome || saving) return;
    setSaving(true);
    setError(null);
    try {
      const trimmedNote = note.trim();
      const result = await saveSessionPlanOutcomeAction(
        planId,
        outcome,
        trimmedNote.length > 0 ? trimmedNote : undefined
      );
      if (!result.success) {
        setError(result.error);
        return;
      }
      setSaved(true);
      setEditing(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się zapisać odpowiedzi."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="print-card space-y-3 rounded-2xl border-2 border-foreground/20 bg-card p-4 shadow-[2px_2px_0_0_var(--foreground)] sm:p-5">
      <div className="space-y-1">
        <h3 className="font-heading text-xl uppercase leading-tight">{heading}</h3>
        {goal && (
          <p className="text-sm text-muted-foreground">
            <span className="font-bold text-foreground">Cel:</span> {goal}
          </p>
        )}
      </div>

      {!canEdit ? (
        <div className="space-y-2">
          <p className="font-mono text-xs text-muted-foreground">
            Odpowiedź:{" "}
            <span className="font-bold text-foreground">
              {outcomeLabel ?? "Brak odpowiedzi"}
            </span>
          </p>
          {note.trim().length > 0 && (
            <div className="rounded-md border-2 border-foreground/15 bg-background p-3 text-sm">
              <p className="mb-1 text-xs font-bold uppercase text-muted-foreground">
                Wnioski po treningu
              </p>
              <p className="whitespace-pre-wrap">{note}</p>
            </div>
          )}
        </div>
      ) : saved && !editing ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-plus">
              <Check className="size-4" aria-hidden="true" />
              Zapisano: {outcomeLabel}
            </p>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-11 rounded-lg border-2 border-foreground/20 px-3 font-heading text-xs uppercase hover:border-foreground sm:min-h-10"
            >
              Zmień
            </button>
          </div>
          {note.trim().length > 0 && (
            <div className="rounded-md border-2 border-foreground/15 bg-background p-3 text-sm">
              <p className="mb-1 text-xs font-bold uppercase text-muted-foreground">
                Wnioski po treningu
              </p>
              <p className="whitespace-pre-wrap">{note}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={heading}>
            {OUTCOME_OPTIONS.map((option) => {
              const active = outcome === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setOutcome(option.value);
                    setError(null);
                  }}
                  className={`min-h-11 rounded-lg border-2 px-4 font-heading text-sm uppercase tracking-wide transition ${
                    active
                      ? option.activeClass
                      : "border-foreground/20 bg-background text-foreground hover:border-foreground"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <label className="block space-y-1 text-xs font-bold uppercase text-muted-foreground">
            Wnioski po treningu
            <textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="np. co zmienić następnym razem"
              className="mt-1 block min-h-11 w-full rounded-md border-2 border-foreground/20 bg-background px-3 py-2 text-base normal-case text-foreground focus:border-foreground focus:outline-none sm:text-sm"
            />
          </label>

          {error && (
            <p role="alert" className="font-mono text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={!outcome || saving}
              onClick={() => void handleSave()}
              className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)]"
            >
              {saving ? "Zapisywanie…" : "Zapisz odpowiedź"}
            </Button>
            {saved && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
                className="min-h-11 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase sm:min-h-10"
              >
                Anuluj
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
