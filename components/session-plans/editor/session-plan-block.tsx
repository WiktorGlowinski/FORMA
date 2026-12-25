"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDown, ArrowUp, ChevronDown, ImagePlus, PenTool, Trash2 } from "lucide-react";
import { ImageUpload } from "@/components/session-plans/image-upload";
import type { SessionPlanEditorBlock } from "@/lib/session-plan-types";

const DrillEditor = dynamic(
  () => import("@/components/drill-diagram/drill-editor").then((mod) => mod.DrillEditor),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 font-mono text-sm text-foreground"
      >
        Ładowanie edytora schematów…
      </div>
    ),
  }
);

interface SessionPlanBlockProps {
  block: SessionPlanEditorBlock;
  index: number;
  count: number;
  canEdit: boolean;
  missingDuration: boolean;
  onChange: (id: string, changes: Partial<SessionPlanEditorBlock>) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onRemove: (id: string) => void;
}

const fieldClassName =
  "min-h-11 w-full min-w-0 rounded-md border-2 border-foreground/20 bg-background px-3 py-2 text-base outline-none focus:border-foreground disabled:opacity-70 sm:text-sm";

export function SessionPlanBlock({
  block,
  index,
  count,
  canEdit,
  missingDuration,
  onChange,
  onMove,
  onRemove,
}: SessionPlanBlockProps) {
  const [showExtraFields, setShowExtraFields] = useState(
    Boolean(
      block.description ||
        block.organization ||
        block.coachingPoints ||
        block.imagePath ||
        block.diagram
    )
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const label = block.title || "Nowe ćwiczenie";
  const hasDiagram = Boolean(block.diagram);
  const hasManualImage = Boolean(block.imagePath && !block.diagram);

  return (
    <article className="min-w-0 rounded-2xl border-2 border-foreground/20 bg-card p-3">
      <div className="min-w-0 space-y-2">
        <label className="block font-heading text-xs uppercase tracking-wide text-muted-foreground">
          Nazwa ćwiczenia
          <input
            value={block.title}
            maxLength={120}
            disabled={!canEdit}
            onChange={(event) => onChange(block.id, { title: event.target.value })}
            className={`${fieldClassName} mt-1 font-sans text-foreground`}
            placeholder="Np. prowadzenie piłki"
          />
        </label>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="block w-32 font-heading text-xs uppercase tracking-wide text-muted-foreground">
            Czas (min)
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              step={1}
              value={block.durationMin ?? ""}
              disabled={!canEdit}
              onChange={(event) =>
                onChange(block.id, {
                  durationMin: event.target.value === "" ? null : Number(event.target.value),
                })
              }
              className={`${fieldClassName} mt-1 font-mono text-foreground`}
              aria-label={`Czas ćwiczenia: ${label}`}
            />
            {missingDuration && block.durationMin === null && (
              <span className="mt-1 block font-mono text-xs text-destructive">
                Uzupełnij czas tego bloku.
              </span>
            )}
          </label>

          {canEdit && (
            <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label={`Akcje bloku: ${label}`}>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onMove(block.id, -1)}
                aria-label={`Przesuń wyżej: ${label}`}
                className="flex size-11 items-center justify-center rounded-md border-2 border-foreground/20 bg-background disabled:opacity-40 sm:size-10"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={index === count - 1}
                onClick={() => onMove(block.id, 1)}
                aria-label={`Przesuń niżej: ${label}`}
                className="flex size-11 items-center justify-center rounded-md border-2 border-foreground/20 bg-background disabled:opacity-40 sm:size-10"
              >
                <ArrowDown className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setShowExtraFields(true)}
                aria-label={`Grafika ćwiczenia: ${label}`}
                className="flex size-11 items-center justify-center rounded-md border-2 border-foreground/20 bg-background sm:size-10"
              >
                <ImagePlus className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExtraFields(true);
                  setEditorOpen(true);
                }}
                aria-label={`Otwórz edytor schematu: ${label}`}
                className="flex size-11 items-center justify-center rounded-md border-2 border-foreground bg-background shadow-[2px_2px_0_0_var(--foreground)] sm:size-10"
              >
                <PenTool className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onRemove(block.id)}
                aria-label={`Usuń blok: ${label}`}
                className="flex size-11 items-center justify-center rounded-md border-2 border-destructive/30 bg-background text-destructive sm:size-10"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-expanded={showExtraFields}
        onClick={() => setShowExtraFields((value) => !value)}
        className="mt-3 flex min-h-11 items-center gap-2 font-heading text-xs uppercase tracking-wide text-primary sm:min-h-10"
      >
        <ChevronDown
          className={`size-4 transition-transform ${showExtraFields ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
        Opis, organizacja i wskazówki
      </button>

      {showExtraFields && (
        <div className="mt-2 grid min-w-0 gap-3">
          <div className="space-y-1">
            <p className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
              Grafika ćwiczenia
            </p>
            {canEdit ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(true)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-foreground bg-background px-3 font-heading text-xs uppercase tracking-wide shadow-[2px_2px_0_0_var(--foreground)] hover:bg-accent sm:min-h-10"
                  >
                    <PenTool className="size-4" aria-hidden="true" />
                    {hasDiagram
                      ? "Edytuj schemat"
                      : hasManualImage
                        ? "Narysuj nowy schemat"
                        : "Narysuj schemat"}
                  </button>
                </div>
                <ImageUpload
                  value={block.imagePath ?? null}
                  signedUrl={block.imageUrl ?? null}
                  onChange={(imagePath) =>
                    onChange(block.id, {
                      imagePath,
                      imageUrl: imagePath === null ? null : block.imageUrl ?? null,
                      diagram: null,
                    })
                  }
                />
                {editorOpen && (
                  <DrillEditor
                    open={editorOpen}
                    initialDiagram={block.diagram ?? null}
                    hasExistingImage={hasManualImage}
                    onCancel={() => setEditorOpen(false)}
                    onSave={({ imagePath, imageUrl, diagram }) => {
                      onChange(block.id, { imagePath, imageUrl, diagram });
                      setEditorOpen(false);
                    }}
                  />
                )}
              </div>
            ) : block.imageUrl ? (
              <div className="overflow-hidden rounded-md border-2 border-foreground/20 bg-background p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={block.imageUrl}
                  alt={`Grafika ćwiczenia: ${label}`}
                  className="max-h-56 w-auto max-w-full rounded object-contain"
                />
              </div>
            ) : (
              <p className="font-mono text-xs text-muted-foreground">Brak grafiki.</p>
            )}
          </div>
          <label className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
            Opis
            <textarea
              rows={3}
              maxLength={2000}
              disabled={!canEdit}
              value={block.description ?? ""}
              onChange={(event) =>
                onChange(block.id, { description: event.target.value || null })
              }
              className={`${fieldClassName} mt-1 resize-y`}
            />
          </label>
          <label className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
            Organizacja
            <textarea
              rows={2}
              maxLength={1000}
              disabled={!canEdit}
              value={block.organization ?? ""}
              onChange={(event) =>
                onChange(block.id, { organization: event.target.value || null })
              }
              className={`${fieldClassName} mt-1 resize-y`}
            />
          </label>
          <label className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
            Wskazówki trenerskie
            <textarea
              rows={2}
              maxLength={1000}
              disabled={!canEdit}
              value={block.coachingPoints ?? ""}
              onChange={(event) =>
                onChange(block.id, { coachingPoints: event.target.value || null })
              }
              className={`${fieldClassName} mt-1 resize-y`}
            />
          </label>
        </div>
      )}
    </article>
  );
}
