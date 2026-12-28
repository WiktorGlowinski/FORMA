"use client";

import dynamic from "next/dynamic";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, PenTool, Plus, Trash2 } from "lucide-react";
import {
  archiveExerciseAction,
  saveExerciseAction,
} from "@/app/actions/session-plans";
import type { Exercise, SaveExerciseInput } from "@/lib/session-plan-types";
import { ImageUpload } from "@/components/session-plans/image-upload";
import { SheetDialog } from "@/components/ui/sheet-dialog";

const DrillEditor = dynamic(
  () => import("@/components/drill-diagram/drill-editor").then((mod) => mod.DrillEditor),
  {
    ssr: false,
    loading: () => (
      <div role="status" className="fixed inset-0 z-[80] flex items-center justify-center bg-background/90 font-mono text-sm">
        Ładowanie edytora schematów…
      </div>
    ),
  }
);

interface ExerciseLibraryProps {
  exercises: Exercise[];
}

interface ExerciseFormProps {
  exercise: Exercise | null;
  onClose: () => void;
  onSaved: (exercise: Exercise) => void;
}

const fieldClassName =
  "mt-1 block min-h-11 w-full rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-base text-foreground sm:min-h-10 sm:text-sm";

function splitLines(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string") return [];
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function ExerciseForm({ exercise, onClose, onSaved }: ExerciseFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [imagePath, setImagePath] = useState<string | null>(exercise?.imagePath ?? null);
  const [imageUrl, setImageUrl] = useState<string | null>(exercise?.imageUrl ?? null);
  const [diagram, setDiagram] = useState(exercise?.diagram ?? null);
  const [editorOpen, setEditorOpen] = useState(false);
  const hasExistingImage = Boolean(imagePath);
  const hasManualImage = Boolean(imagePath && !diagram);
  const hasDiagram = Boolean(diagram);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const form = new FormData(event.currentTarget);
    const durationValue = typeof form.get("duration") === "string" ? form.get("duration") : "";
    const input: SaveExerciseInput = {
      id: exercise?.id,
      title: typeof form.get("title") === "string" ? String(form.get("title")).trim() : "",
      description: typeof form.get("description") === "string" ? String(form.get("description")).trim() || null : null,
      organization: typeof form.get("organization") === "string" ? String(form.get("organization")).trim() || null : null,
      coachingPoints: typeof form.get("coachingPoints") === "string" ? String(form.get("coachingPoints")).trim() || null : null,
      equipment: typeof form.get("equipment") === "string" ? String(form.get("equipment")).trim() || null : null,
      defaultDurationMin: typeof durationValue === "string" && durationValue !== "" ? Number(durationValue) : null,
      ageGroups: splitLines(form.get("ageGroups")),
      themes: splitLines(form.get("themes")),
      visibility: form.get("visibility") === "private" ? "private" : "club",
      imagePath,
      diagram,
    };

    startTransition(async () => {
      const result = await saveExerciseAction(input);
      if (!result.success) {
        setError(result.error);
        return;
      }
      onSaved(result.data);
    });
  }

  return (
    <SheetDialog
      open
      title={exercise ? "Edytuj ćwiczenie" : "Dodaj ćwiczenie"}
      titleId="exercise-form-title"
      onClose={onClose}
      closeDisabled={isPending}
      closeOnEscape={!isPending}
      maxWidthClassName="sm:max-w-2xl"
    >
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2 text-xs font-bold uppercase text-muted-foreground">
            Tytuł *
            <input name="title" required minLength={2} maxLength={120} defaultValue={exercise?.title ?? ""} className={fieldClassName} />
          </label>
          <label className="sm:col-span-2 text-xs font-bold uppercase text-muted-foreground">
            Opis
            <textarea name="description" rows={3} maxLength={2000} defaultValue={exercise?.description ?? ""} className={fieldClassName} />
          </label>
          <label className="text-xs font-bold uppercase text-muted-foreground">
            Organizacja
            <textarea name="organization" rows={3} maxLength={2000} defaultValue={exercise?.organization ?? ""} className={fieldClassName} />
          </label>
          <label className="text-xs font-bold uppercase text-muted-foreground">
            Wskazówki
            <textarea name="coachingPoints" rows={3} maxLength={2000} defaultValue={exercise?.coachingPoints ?? ""} className={fieldClassName} />
          </label>
          <label className="text-xs font-bold uppercase text-muted-foreground">
            Sprzęt
            <input name="equipment" maxLength={500} defaultValue={exercise?.equipment ?? ""} className={fieldClassName} />
          </label>
          <label className="text-xs font-bold uppercase text-muted-foreground">
            Domyślny czas (min)
            <input name="duration" type="number" min={1} max={300} defaultValue={exercise?.defaultDurationMin ?? ""} className={fieldClassName} />
          </label>
          <label className="text-xs font-bold uppercase text-muted-foreground">
            Kategorie wiekowe
            <textarea name="ageGroups" rows={3} placeholder={"U6\nU7\nU8"} defaultValue={exercise?.ageGroups.join("\n") ?? ""} className={fieldClassName} />
          </label>
          <label className="text-xs font-bold uppercase text-muted-foreground">
            Tematy
            <textarea name="themes" rows={3} placeholder={"Prowadzenie piłki\nGra 1v1"} defaultValue={exercise?.themes.join("\n") ?? ""} className={fieldClassName} />
          </label>
          <label className="sm:col-span-2 text-xs font-bold uppercase text-muted-foreground">
            Widoczność
            <select name="visibility" defaultValue={exercise?.visibility ?? "club"} className={fieldClassName}>
              <option value="club">Dla klubu</option>
              <option value="private">Prywatne</option>
            </select>
          </label>
          <div className="space-y-2 sm:col-span-2">
            <p className="text-xs font-bold uppercase text-muted-foreground">Grafika ćwiczenia</p>
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-foreground bg-background px-3 text-xs font-bold uppercase shadow-[2px_2px_0_0_var(--foreground)]"
            >
              <PenTool className="size-4" aria-hidden="true" />
              {hasDiagram ? "Edytuj schemat" : hasManualImage ? "Narysuj nowy schemat" : "Narysuj schemat"}
            </button>
            <ImageUpload
              value={imagePath}
              signedUrl={imageUrl}
              disabled={isPending}
              onChange={(nextPath) => {
                setImagePath(nextPath);
                setImageUrl(nextPath === null ? null : imageUrl);
                setDiagram(null);
              }}
            />
            {editorOpen && (
              <DrillEditor
                open={editorOpen}
                initialDiagram={diagram}
                hasExistingImage={hasExistingImage}
                onCancel={() => setEditorOpen(false)}
                onSave={(saved) => {
                  setImagePath(saved.imagePath);
                  setImageUrl(saved.imageUrl);
                  setDiagram(saved.diagram);
                  setEditorOpen(false);
                }}
              />
            )}
          </div>

          {error && (
            <div role="alert" className="sm:col-span-2 rounded-lg border-2 border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={isPending} className="min-h-11 rounded-lg border-2 border-foreground/20 px-5 text-xs font-bold uppercase sm:min-h-10">
              Anuluj
            </button>
            <button type="submit" disabled={isPending} className="min-h-11 rounded-lg border-2 border-foreground bg-primary px-5 text-xs font-bold uppercase text-primary-foreground disabled:opacity-50 sm:min-h-10">
              {isPending ? "Zapisywanie..." : "Zapisz"}
            </button>
          </div>
        </form>
    </SheetDialog>
  );
}

export function ExerciseLibrary({ exercises }: ExerciseLibraryProps) {
  const router = useRouter();
  const [items, setItems] = useState(exercises);
  const [editing, setEditing] = useState<Exercise | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(exercise: Exercise) {
    setEditing(exercise);
    setFormOpen(true);
  }

  function handleSaved(exercise: Exercise) {
    setItems((current) =>
      exercise.id && current.some((item) => item.id === exercise.id)
        ? current.map((item) => item.id === exercise.id ? exercise : item)
        : [exercise, ...current],
    );
    setFormOpen(false);
    setEditing(null);
    router.refresh();
  }

  function handleArchive(exercise: Exercise) {
    setError(null);
    startTransition(async () => {
      const result = await archiveExerciseAction(exercise.id);
      if (!result.success) {
        setError(result.error);
        setArchivingId(null);
        return;
      }
      setItems((current) => current.filter((item) => item.id !== exercise.id));
      setArchivingId(null);
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex justify-end">
        <button type="button" onClick={openCreate} className="inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-foreground bg-primary px-4 text-xs font-bold uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10">
          <Plus className="size-4" />
          Dodaj ćwiczenie
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border-2 border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {items.length === 0 && (
        <div className="rounded-2xl border-2 border-foreground/20 bg-card p-6">
          <h2 className="font-heading text-2xl uppercase">Brak ćwiczeń</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Dodaj pierwsze ćwiczenie do biblioteki klubu.
          </p>
        </div>
      )}

      {items.map((exercise) => (
        <article key={exercise.id} className="min-w-0 rounded-2xl border-2 border-foreground/20 bg-card p-4 shadow-[2px_2px_0_0_var(--foreground)]">
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 font-heading text-2xl uppercase leading-tight">{exercise.title}</h2>
            {exercise.defaultDurationMin !== null && (
              <span className="shrink-0 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 font-mono text-xs font-bold text-primary">
                {exercise.defaultDurationMin} min
              </span>
            )}
          </div>
          {exercise.imageUrl && (
            <div className="mt-3 overflow-hidden rounded-lg border-2 border-foreground/20 bg-background p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={exercise.imageUrl}
                alt={`Grafika ćwiczenia: ${exercise.title}`}
                className="max-h-40 w-auto max-w-full rounded object-contain"
              />
            </div>
          )}
          {exercise.description && (
            <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{exercise.description}</p>
          )}
          {exercise.themes.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {exercise.themes.map((value) => (
                <span key={value} className="rounded-md border border-foreground/20 px-2 py-1 font-mono text-xs">{value}</span>
              ))}
            </div>
          )}
          {exercise.ageGroups.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">{exercise.ageGroups.join(", ")}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2 border-t-2 border-foreground/10 pt-3">
            <button type="button" onClick={() => openEdit(exercise)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-foreground/20 px-3 text-xs font-bold uppercase sm:min-h-10">
              <Pencil className="size-4" />
              Edytuj
            </button>
            {archivingId === exercise.id ? (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setArchivingId(null)} disabled={isPending} className="min-h-11 rounded-lg border-2 border-foreground/20 px-3 text-xs font-bold uppercase sm:min-h-10">
                  Anuluj
                </button>
                <button type="button" onClick={() => handleArchive(exercise)} disabled={isPending} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-destructive bg-destructive/10 px-3 text-xs font-bold uppercase text-destructive sm:min-h-10">
                  <Trash2 className="size-4" />
                  Potwierdź
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setArchivingId(exercise.id)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-foreground/20 px-3 text-xs font-bold uppercase text-destructive sm:min-h-10">
                <Trash2 className="size-4" />
                Archiwizuj
              </button>
            )}
          </div>
        </article>
      ))}

      {formOpen && (
        <ExerciseForm
          exercise={editing}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSaved={handleSaved}
        />
      )}
    </>
  );
}
