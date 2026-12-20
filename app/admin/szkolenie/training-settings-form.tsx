"use client";

import { useState } from "react";
import { Check, ClipboardList, LoaderCircle, Lock, Save } from "lucide-react";
import { updateTrainingSettingsAction } from "@/app/actions/session-plans";
import type { TrainingProgramProfile, TrainingSettings } from "@/lib/session-plan-types";
import { getRequiredFields } from "@/lib/training-program";
import { cn } from "@/lib/utils";

const PROFILE_OPTIONS: Array<{
  value: TrainingProgramProfile;
  label: string;
  description: string;
}> = [
  {
    value: "standard",
    label: "Standard",
    description: "Prosty konspekt dla każdego klubu: trener sam decyduje, jak szczegółowo opisze zajęcia.",
  },
  {
    value: "pzpn",
    label: "Program Certyfikacji PZPN dla Szkółek Piłkarskich",
    description:
      "Dla klubów w programie certyfikacji: pełny konspekt z trzema częściami i eksport PDF w układzie wymaganym przez PZPN.",
  },
];

type SaveState = { kind: "idle" } | { kind: "saved" } | { kind: "error"; message: string };

/** Sekcja „Szkolenie” w panelu administratora: moduł konspektów i profil programu. */
export function TrainingSettingsForm({
  initialSettings,
  canEdit,
}: {
  initialSettings: TrainingSettings;
  canEdit: boolean;
}) {
  const [saved, setSaved] = useState(initialSettings);
  const [sessionPlansEnabled, setSessionPlansEnabled] = useState(initialSettings.sessionPlansEnabled);
  const [programProfile, setProgramProfile] = useState(initialSettings.programProfile);
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });

  const isDirty =
    sessionPlansEnabled !== saved.sessionPlansEnabled || programProfile !== saved.programProfile;

  function markChanged() {
    setSaveState({ kind: "idle" });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || !isDirty || saving) return;

    setSaving(true);
    setSaveState({ kind: "idle" });
    try {
      // Wysyłamy tylko te dwa pola: pozostałe ustawienia akcja zachowuje bez zmian.
      const result = await updateTrainingSettingsAction({ sessionPlansEnabled, programProfile });
      if (result.success) {
        setSaved(result.data);
        setSessionPlansEnabled(result.data.sessionPlansEnabled);
        setProgramProfile(result.data.programProfile);
        setSaveState({ kind: "saved" });
      } else {
        setSaveState({ kind: "error", message: result.error || "Nie udało się zapisać ustawień szkolenia." });
      }
    } catch (error: unknown) {
      setSaveState({
        kind: "error",
        message: error instanceof Error ? error.message : "Nie udało się połączyć z serwerem. Spróbuj ponownie.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="border-b-2 border-foreground/15 pb-6">
        <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">Ustawienia klubu</p>
        <h1 className="mt-1 font-heading text-4xl uppercase tracking-tight sm:text-5xl">Szkolenie</h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          Zdecyduj, czy trenerzy układają konspekty treningów i według jakich zasad.
        </p>
      </div>

      {!canEdit && (
        <p className="flex items-start gap-2 rounded-xl border-2 border-foreground/20 bg-muted/40 p-3 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" />
          Podgląd. Ustawienia szkolenia może zmienić tylko administrator klubu.
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-2xl border-2 border-foreground/20 bg-card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ClipboardList className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 id="session-plans-label" className="font-heading text-xl font-bold uppercase">
                  Konspekty treningów
                </h2>
                <p id="session-plans-description" className="mt-1 text-sm text-muted-foreground">
                  Trenerzy układają plan zajęć przy treningu i eksportują go do PDF. Po wyłączeniu konspekty znikają z
                  ekranów trenera, ale zapisane plany zostają w systemie.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sessionPlansEnabled}
              aria-labelledby="session-plans-label"
              aria-describedby="session-plans-description"
              disabled={!canEdit || saving}
              onClick={() => {
                setSessionPlansEnabled((current) => !current);
                markChanged();
              }}
              className={cn(
                "relative inline-flex h-8 w-14 shrink-0 items-center rounded-lg border-2 border-foreground transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none",
                sessionPlansEnabled ? "bg-primary" : "bg-muted"
              )}
            >
              <span className="sr-only">{sessionPlansEnabled ? "Włączone" : "Wyłączone"}</span>
              <span
                aria-hidden
                className={cn(
                  "inline-block size-5 rounded-md border-2 border-foreground bg-background transition-transform duration-200 motion-reduce:transition-none",
                  sessionPlansEnabled ? "translate-x-7" : "translate-x-1"
                )}
              />
            </button>
          </div>
          <p className="mt-3 font-mono text-[10px] font-bold uppercase text-primary">
            {sessionPlansEnabled ? "Włączone" : "Wyłączone"}
          </p>
        </section>

        <fieldset
          disabled={!canEdit || saving}
          className={cn(
            "space-y-3 rounded-2xl border-2 border-foreground/20 bg-card p-4 sm:p-5",
            !sessionPlansEnabled && "opacity-70"
          )}
        >
          <legend className="sr-only">Profil programu szkolenia</legend>
          <div aria-hidden>
            <h2 className="font-heading text-xl font-bold uppercase">Profil programu</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Profil ustala, co musi zawierać konspekt, żeby trener mógł oznaczyć go jako gotowy.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {PROFILE_OPTIONS.map((option) => {
              const checked = programProfile === option.value;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-xl border-2 p-4 transition-colors has-[:disabled]:cursor-not-allowed has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    checked ? "border-foreground bg-primary/10 shadow-[2px_2px_0_0_var(--foreground)]" : "border-foreground/20 bg-background"
                  )}
                >
                  <input
                    type="radio"
                    name="programProfile"
                    value={option.value}
                    checked={checked}
                    onChange={() => {
                      setProgramProfile(option.value);
                      markChanged();
                    }}
                    className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
                  />
                  <span className="min-w-0">
                    <span className="block font-heading text-lg font-bold uppercase leading-tight">{option.label}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">{option.description}</span>
                    <span className="mt-2 block font-mono text-[11px] text-foreground">
                      Wymagane do „Gotowy”: {getRequiredFields(option.value).join(", ")}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {!sessionPlansEnabled && (
            <p className="font-mono text-[11px] text-muted-foreground">
              Profil zacznie działać po włączeniu konspektów.
            </p>
          )}
        </fieldset>

        {canEdit && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={!isDirty || saving}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary px-5 text-xs font-heading font-black tracking-wider text-primary-foreground uppercase shadow-[3px_3px_0_0_var(--foreground)] transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
              {saving ? "Zapisuję..." : "Zapisz ustawienia"}
            </button>
            <p role="status" aria-live="polite" className="min-h-5 text-sm">
              {saveState.kind === "saved" && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                  <Check className="size-4" /> Zapisano
                </span>
              )}
              {saveState.kind === "error" && <span className="text-destructive">{saveState.message}</span>}
              {saveState.kind === "idle" && isDirty && (
                <span className="text-muted-foreground">Masz niezapisane zmiany.</span>
              )}
            </p>
          </div>
        )}
      </form>
    </div>
  );
}
