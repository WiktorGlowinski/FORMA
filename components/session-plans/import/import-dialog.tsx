"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { importSessionPlanAction } from "@/app/actions/session-plans";
import {
  ImageUpload,
  uploadSessionPlanImage,
} from "@/components/session-plans/image-upload";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error-message";
import { parseSessionPlanText } from "@/lib/session-plan-import/parse-text";
import type {
  ImportedBlock,
  ImportedSessionPlan,
} from "@/lib/session-plan-import/types";
import {
  SESSION_PLAN_PARTS,
  type SessionPlanBlockInput,
  type SessionPlanPart,
  type TrainingProgramProfile,
} from "@/lib/session-plan-types";

const PART_LABELS: Record<SessionPlanPart, string> = {
  wstepna: "Część wstępna",
  glowna: "Część główna",
  koncowa: "Część końcowa",
};

interface EditableBlock extends ImportedBlock {
  clientId: string;
  imagePath: string | null;
}

interface ImportDialogProps {
  trainingId: string;
  programProfile: TrainingProgramProfile;
  hasExistingContent: boolean;
  onClose: () => void;
  onImported: (info: { exercisesAdded: number }) => Promise<void> | void;
}

const fieldClass =
  "min-h-10 w-full min-w-0 rounded-md border-2 border-foreground/20 bg-background px-3 py-1.5 text-sm outline-none focus:border-foreground";
const guessClass = "border-bib bg-bib/15";

export function ImportDialog({
  trainingId,
  programProfile,
  hasExistingContent,
  onClose,
  onImported,
}: ImportDialogProps) {
  const isPzpn = programProfile === "pzpn";
  const [step, setStep] = useState<"source" | "preview" | "confirm">("source");
  const [rawText, setRawText] = useState("");
  const [draft, setDraft] = useState<ImportedSessionPlan | null>(null);
  const [blocks, setBlocks] = useState<EditableBlock[]>([]);
  const [saveToLibrary, setSaveToLibrary] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(isPzpn);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleAnalyze() {
    setError(null);
    const parsed = parseSessionPlanText(rawText);
    setDraft(parsed);
    setBlocks(
      parsed.blocks.map((block) => ({
        ...block,
        clientId: crypto.randomUUID(),
        imagePath: null,
      }))
    );
    setStep("preview");
  }

  function updateBlock(clientId: string, changes: Partial<EditableBlock>) {
    setBlocks((current) =>
      current.map((block) => (block.clientId === clientId ? { ...block, ...changes } : block))
    );
  }

  function moveBlock(clientId: string, direction: -1 | 1) {
    setBlocks((current) => {
      const idx = current.findIndex((b) => b.clientId === clientId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  }

  function removeBlock(clientId: string) {
    setBlocks((current) => current.filter((b) => b.clientId !== clientId));
  }

  function addBlock(part: SessionPlanPart) {
    if (blocks.length >= 30) return;
    setBlocks((current) => [
      ...current,
      {
        clientId: crypto.randomUUID(),
        part,
        title: "Nowe ćwiczenie",
        durationMin: null,
        description: null,
        organization: null,
        coachingPoints: null,
        image: null,
        imagePath: null,
        confidence: {},
      },
    ]);
  }

  function appendUnassignedToNotes() {
    if (!draft || !draft.unassignedText.trim()) return;
    setDraft({
      ...draft,
      notes: draft.notes
        ? `${draft.notes}\n${draft.unassignedText}`
        : draft.unassignedText,
      unassignedText: "",
    });
  }

  function requestSave() {
    if (!draft) return;
    setError(null);
    if (hasExistingContent && step !== "confirm") {
      setStep("confirm");
      return;
    }
    void handleConfirmSave();
  }

  async function handleConfirmSave() {
    if (!draft || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const blockInputs: SessionPlanBlockInput[] = [];
      const partCounters: Record<SessionPlanPart, number> = {
        wstepna: 0,
        glowna: 0,
        koncowa: 0,
      };

      for (const block of blocks) {
        let finalImagePath = block.imagePath;
        if (!finalImagePath && block.image?.blob) {
          finalImagePath = await uploadSessionPlanImage(block.image.blob);
        }
        const position = partCounters[block.part];
        partCounters[block.part] += 1;
        blockInputs.push({
          part: block.part,
          position,
          exerciseId: null,
          title: block.title.trim() || "Ćwiczenie",
          durationMin: block.durationMin,
          description: block.description,
          organization: block.organization,
          coachingPoints: block.coachingPoints,
          imagePath: finalImagePath,
        });
      }

      const result = await importSessionPlanAction(trainingId, {
        goal: draft.goal || draft.topic || null,
        equipment: draft.equipmentOther,
        notes: draft.notes,
        gameObjective: draft.gameObjective,
        gamePrinciples: draft.gamePrinciples,
        actions: draft.actions,
        sessionNumber: draft.sessionNumber,
        playerCount: draft.playerCount,
        equipmentItems: draft.equipmentItems,
        blocks: blockInputs,
        saveExercisesToLibrary: saveToLibrary,
      });
      if (!result.success) {
        setError(result.error);
        setStep("preview");
        return;
      }

      await onImported({ exercisesAdded: result.data.exercisesAdded });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się zapisać importowanego konspektu."));
      setStep("preview");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-0 sm:p-4"
    >
      <div className="flex h-full w-full flex-col gap-4 overflow-y-auto border-2 border-foreground bg-card p-4 shadow-[4px_4px_0_0_var(--foreground)] sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-lg sm:p-5">
        <div className="flex items-center justify-between gap-3 border-b-2 border-foreground/15 pb-3">
          <h2 id="import-dialog-title" className="font-heading text-2xl uppercase leading-tight">
            Importuj konspekt
          </h2>
          <button
            type="button"
            aria-label="Zamknij"
            disabled={submitting}
            onClick={onClose}
            className="flex size-10 shrink-0 items-center justify-center rounded-lg border-2 border-foreground/20 hover:border-foreground"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-md border-2 border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive">
            {error}
          </p>
        )}

        {step === "source" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex min-h-10 items-center rounded-lg border-2 border-foreground bg-primary px-3 font-heading text-xs uppercase text-primary-foreground">
                Wklej tekst
              </span>
              <button
                type="button"
                disabled
                className="inline-flex min-h-10 items-center rounded-lg border-2 border-foreground/15 bg-muted px-3 font-heading text-xs uppercase text-muted-foreground opacity-70"
              >
                Plik Word lub PDF (wkrótce)
              </button>
              <button
                type="button"
                disabled
                className="inline-flex min-h-10 items-center rounded-lg border-2 border-foreground/15 bg-muted px-3 font-heading text-xs uppercase text-muted-foreground opacity-70"
              >
                Zdjęcie lub skan (wkrótce)
              </button>
            </div>

            <label className="block space-y-1 font-heading text-xs uppercase tracking-wide text-muted-foreground">
              Tekst konspektu
              <textarea
                rows={10}
                value={rawText}
                onChange={(event) => setRawText(event.target.value)}
                placeholder="Wklej tutaj tekst konspektu z Worda, maila lub notatek…"
                className={`${fieldClass} mt-1 resize-y font-sans normal-case text-foreground`}
              />
            </label>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase"
              >
                Anuluj
              </button>
              <Button
                type="button"
                disabled={!rawText.trim()}
                onClick={handleAnalyze}
                className="min-h-10 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)]"
              >
                Analizuj tekst
              </Button>
            </div>
          </div>
        )}

        {step === "confirm" && (
          <div className="space-y-4">
            <p className="rounded-lg border-2 border-bib bg-bib/15 p-4 text-sm font-medium text-foreground">
              Import zastąpi obecną treść konspektu.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep("preview")}
                className="min-h-10 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase"
              >
                Anuluj
              </button>
              <Button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmSave()}
                className="min-h-10 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)]"
              >
                {submitting ? "Zapisywanie…" : "Potwierdź"}
              </Button>
            </div>
          </div>
        )}

        {step === "preview" && draft && (
          <div className="space-y-4">
            {draft.warnings.length > 0 && (
              <div className="space-y-1 rounded-md border-2 border-bib bg-bib/15 p-3 text-xs">
                <p className="font-heading uppercase">Ostrzeżenia</p>
                <ul className="list-disc space-y-0.5 pl-4 font-mono">
                  {draft.warnings.map((warning, idx) => (
                    <li key={idx}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            <section className="grid gap-3 rounded-md border-2 border-foreground/15 bg-background p-3 sm:grid-cols-2">
              <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                Cel treningu
                <textarea
                  rows={2}
                  maxLength={500}
                  value={draft.goal ?? ""}
                  onChange={(event) =>
                    setDraft({ ...draft, goal: event.target.value || null })
                  }
                  className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                />
              </label>

              {isPzpn ? (
                <>
                  <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                    Cel gry
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draft.gameObjective ?? ""}
                      onChange={(event) =>
                        setDraft({ ...draft, gameObjective: event.target.value || null })
                      }
                      className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                    />
                  </label>
                  <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                    Zasady gry
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draft.gamePrinciples ?? ""}
                      onChange={(event) =>
                        setDraft({ ...draft, gamePrinciples: event.target.value || null })
                      }
                      className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                    />
                  </label>
                  <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                    Działania
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draft.actions ?? ""}
                      onChange={(event) =>
                        setDraft({ ...draft, actions: event.target.value || null })
                      }
                      className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                    />
                  </label>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    aria-expanded={showMoreDetails}
                    onClick={() => setShowMoreDetails((v) => !v)}
                    className="font-heading text-xs uppercase tracking-wide text-primary"
                  >
                    Więcej szczegółów
                  </button>
                  {showMoreDetails && (
                    <div className="mt-2 grid gap-2">
                      <label className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
                        Cel gry
                        <input
                          value={draft.gameObjective ?? ""}
                          maxLength={500}
                          onChange={(event) =>
                            setDraft({ ...draft, gameObjective: event.target.value || null })
                          }
                          className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                        />
                      </label>
                      <label className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
                        Działania
                        <input
                          value={draft.actions ?? ""}
                          maxLength={500}
                          onChange={(event) =>
                            setDraft({ ...draft, actions: event.target.value || null })
                          }
                          className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                Notatki
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={draft.notes ?? ""}
                  onChange={(event) =>
                    setDraft({ ...draft, notes: event.target.value || null })
                  }
                  className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                />
              </label>
            </section>

            {draft.unassignedText.trim().length > 0 && (
              <section className="space-y-2 rounded-md border-2 border-foreground/20 bg-muted/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading text-sm uppercase">Nieprzypisany tekst</h3>
                  <button
                    type="button"
                    onClick={appendUnassignedToNotes}
                    className="min-h-9 rounded-md border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase hover:border-foreground"
                  >
                    Dodaj do notatek
                  </button>
                </div>
                <p className="whitespace-pre-line font-mono text-xs text-muted-foreground">
                  {draft.unassignedText}
                </p>
              </section>
            )}

            <div className="space-y-4">
              {SESSION_PLAN_PARTS.map((part) => {
                const partBlocks = blocks.filter((b) => b.part === part);
                return (
                  <section key={part} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-foreground/15 pb-1">
                      <h3 className="font-heading text-lg uppercase">{PART_LABELS[part]}</h3>
                      <button
                        type="button"
                        disabled={blocks.length >= 30}
                        onClick={() => addBlock(part)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-md border-2 border-foreground/20 bg-card px-2.5 font-heading text-xs uppercase disabled:opacity-50"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Dodaj blok
                      </button>
                    </div>
                    {partBlocks.map((block) => (
                      <article
                        key={block.clientId}
                        className={`space-y-2 rounded-md border-2 bg-background p-3 ${
                          block.confidence.part === "guess" ? guessClass : "border-foreground/15"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_7rem_9rem]">
                            <input
                              value={block.title}
                              maxLength={120}
                              aria-label="Nazwa ćwiczenia"
                              onChange={(event) =>
                                updateBlock(block.clientId, { title: event.target.value })
                              }
                              className={`${fieldClass} ${
                                block.confidence.title === "guess" ? guessClass : ""
                              }`}
                            />
                            <input
                              type="number"
                              min={1}
                              max={120}
                              value={block.durationMin ?? ""}
                              aria-label={`Czas: ${block.title}`}
                              placeholder="min"
                              onChange={(event) =>
                                updateBlock(block.clientId, {
                                  durationMin:
                                    event.target.value === "" ? null : Number(event.target.value),
                                })
                              }
                              className={`${fieldClass} font-mono ${
                                block.confidence.durationMin === "guess" ? guessClass : ""
                              }`}
                            />
                            <select
                              value={block.part}
                              aria-label={`Część: ${block.title}`}
                              onChange={(event) =>
                                updateBlock(block.clientId, {
                                  part: event.target.value as SessionPlanPart,
                                  confidence: { ...block.confidence, part: "sure" },
                                })
                              }
                              className={fieldClass}
                            >
                              {SESSION_PLAN_PARTS.map((p) => (
                                <option key={p} value={p}>
                                  {PART_LABELS[p]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex shrink-0 flex-col gap-1">
                            <button
                              type="button"
                              aria-label={`Przesuń wyżej: ${block.title}`}
                              onClick={() => moveBlock(block.clientId, -1)}
                              className="flex size-9 items-center justify-center rounded border-2 border-foreground/20"
                            >
                              <ArrowUp className="size-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Przesuń niżej: ${block.title}`}
                              onClick={() => moveBlock(block.clientId, 1)}
                              className="flex size-9 items-center justify-center rounded border-2 border-foreground/20"
                            >
                              <ArrowDown className="size-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Usuń: ${block.title}`}
                              onClick={() => removeBlock(block.clientId)}
                              className="flex size-9 items-center justify-center rounded border-2 border-destructive/30 text-destructive"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          maxLength={2000}
                          value={block.description ?? ""}
                          placeholder="Opis / przebieg"
                          onChange={(event) =>
                            updateBlock(block.clientId, {
                              description: event.target.value || null,
                            })
                          }
                          className={`${fieldClass} ${
                            block.confidence.description === "guess" ? guessClass : ""
                          }`}
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={block.organization ?? ""}
                            placeholder="Organizacja / pole gry"
                            onChange={(event) =>
                              updateBlock(block.clientId, {
                                organization: event.target.value || null,
                              })
                            }
                            className={fieldClass}
                          />
                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={block.coachingPoints ?? ""}
                            placeholder="Wskazówki"
                            onChange={(event) =>
                              updateBlock(block.clientId, {
                                coachingPoints: event.target.value || null,
                              })
                            }
                            className={fieldClass}
                          />
                        </div>
                        <ImageUpload
                          value={block.imagePath}
                          onChange={(imagePath) =>
                            updateBlock(block.clientId, { imagePath })
                          }
                          disabled={submitting}
                        />
                      </article>
                    ))}
                  </section>
                );
              })}
            </div>

            <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border-2 border-foreground/15 bg-background p-3 text-sm">
              <input
                type="checkbox"
                checked={saveToLibrary}
                onChange={(event) => setSaveToLibrary(event.target.checked)}
                className="size-4 accent-primary"
              />
              Zapisz ćwiczenia także do biblioteki klubu
            </label>

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep("source")}
                className="min-h-10 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase"
              >
                Wróć do tekstu
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-10 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase"
                >
                  Anuluj
                </button>
                <Button
                  type="button"
                  disabled={submitting || blocks.length === 0}
                  onClick={requestSave}
                  className="min-h-10 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)]"
                >
                  {submitting ? "Zapisywanie…" : "Zapisz jako szkic"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
