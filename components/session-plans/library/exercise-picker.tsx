"use client";

import { useMemo, useState } from "react";
import type { Exercise } from "@/lib/session-plan-types";

interface ExercisePickerProps {
  exercises: Exercise[];
  onSelect: (exercise: Exercise) => void;
  selectedId?: string | null;
}

export function ExercisePicker({
  exercises,
  onSelect,
  selectedId = null,
}: ExercisePickerProps) {
  const [search, setSearch] = useState("");
  const filteredExercises = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("pl");
    if (!normalizedSearch) return exercises;
    return exercises.filter((exercise) =>
      [
        exercise.title,
        exercise.description ?? "",
        exercise.organization ?? "",
        exercise.coachingPoints ?? "",
        ...exercise.themes,
        ...exercise.ageGroups,
      ]
        .join(" ")
        .toLocaleLowerCase("pl")
        .includes(normalizedSearch),
    );
  }, [exercises, search]);

  return (
    <div className="space-y-3">
      <label className="block text-xs font-bold uppercase text-muted-foreground">
        Wyszukaj ćwiczenie
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={120}
          placeholder="Nazwa, temat lub opis"
          className="mt-1 block min-h-11 w-full rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-base normal-case text-foreground sm:min-h-10 sm:text-sm"
        />
      </label>

      {filteredExercises.length === 0 ? (
        <div className="rounded-lg border-2 border-foreground/15 bg-card p-4 text-sm text-muted-foreground">
          Nie znaleziono ćwiczeń.
        </div>
      ) : (
        <div className="max-h-96 space-y-2 overflow-y-auto" aria-label="Lista ćwiczeń">
          {filteredExercises.map((exercise) => (
            <article
              key={exercise.id}
              className={`flex min-w-0 items-center gap-3 rounded-lg border-2 p-3 ${
                selectedId === exercise.id
                  ? "border-foreground bg-primary/10"
                  : "border-foreground/15 bg-card"
              }`}
            >
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-lg uppercase leading-tight">{exercise.title}</h3>
                {exercise.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{exercise.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSelect(exercise)}
                className="min-h-11 shrink-0 rounded-lg border-2 border-foreground bg-primary px-3 text-xs font-bold uppercase text-primary-foreground sm:min-h-10"
              >
                Wybierz
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
