"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle } from "lucide-react";
import {
  markSessionPlanReadyAction,
  saveSessionPlanAction,
} from "@/app/actions/session-plans";
import { SessionPlanPart } from "@/components/session-plans/editor/session-plan-part";
import { ActionChip } from "@/components/ui/action-chip";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { formatTrainingDate } from "@/components/coach/data";
import { getErrorMessage } from "@/lib/error-message";
import {
  SESSION_PLAN_PARTS,
  type SessionPlanEditorBlock,
  type SessionPlanEditorData,
  type SessionPlanPart as SessionPlanPartKey,
  type SaveSessionPlanInput,
  type SessionPlanStatus,
} from "@/lib/session-plan-types";

const PART_TITLES: Record<SessionPlanPartKey, string> = {
  wstepna: "Część wstępna",
  glowna: "Część główna",
  koncowa: "Część końcowa",
};

type SaveStatus = "saved" | "saving" | "error";

function getTrainingDuration(startTime: string | null, endTime: string | null): number | null {
  if (!startTime || !endTime) return null;
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  if (
    !Number.isInteger(startHour) ||
    !Number.isInteger(startMinute) ||
    !Number.isInteger(endHour) ||
    !Number.isInteger(endMinute)
  ) {
    return null;
  }
  const duration = endHour * 60 + endMinute - (startHour * 60 + startMinute);
  return duration > 0 ? duration : null;
}

function toSaveInput(
  trainingId: string,
  goal: string,
  equipment: string,
  notes: string,
  blocks: SessionPlanEditorBlock[]
): SaveSessionPlanInput {
  return {
    trainingId,
    goal: goal || null,
    equipment: equipment || null,
    notes: notes || null,
    blocks: blocks.map((block) => ({
      part: block.part,
      position: block.position,
      exerciseId: block.exerciseId,
      title: block.title,
      durationMin: block.durationMin,
      description: block.description,
      organization: block.organization,
      coachingPoints: block.coachingPoints,
    })),
  };
}

export function SessionPlanEditor({ data }: { data: SessionPlanEditorData }) {
  const router = useRouter();
  const [goal, setGoal] = useState(data.plan.goal ?? "");
  const [equipment, setEquipment] = useState(data.plan.equipment ?? "");
  const [notes, setNotes] = useState(data.plan.notes ?? "");
  const [blocks, setBlocks] = useState(data.plan.blocks);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [planStatus, setPlanStatus] = useState(data.plan.status);
  const [readinessMissing, setReadinessMissing] = useState<string[]>([]);
  const [readyError, setReadyError] = useState<string | null>(null);
  const [autoDowngradeNotice, setAutoDowngradeNotice] = useState<string | null>(null);
  const [markingReady, setMarkingReady] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [revision, setRevision] = useState(0);
  const revisionRef = useRef(0);
  const lastSavedRevisionRef = useRef(0);
  const planStatusRef = useRef(data.plan.status);
  const savingRef = useRef(false);
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const pendingSaveRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const latestInputRef = useRef(
    toSaveInput(data.training.id, goal, equipment, notes, blocks)
  );
  const saveLatestRef = useRef<() => Promise<boolean>>(async () => true);
  useEffect(() => {
    latestInputRef.current = toSaveInput(data.training.id, goal, equipment, notes, blocks);
    saveLatestRef.current = async (): Promise<boolean> => {
      if (savingRef.current) {
        pendingSaveRef.current = true;
        return false;
      }

      const saveRevision = revisionRef.current;
      const input = latestInputRef.current;
      const invalidBlock = input.blocks.find(
        (block) =>
          !block.title.trim() ||
          (block.durationMin !== null &&
            (!Number.isInteger(block.durationMin) ||
              block.durationMin < 1 ||
              block.durationMin > 120))
      );
      if (input.blocks.length > 30 || invalidBlock) {
        setSaveStatus("error");
        setSaveError("Uzupełnij poprawną nazwę i czas bloku (1–120 min) przed zapisem.");
        return false;
      }

      savingRef.current = true;
      setSaveStatus("saving");
      const task = (async (): Promise<boolean> => {
        try {
          const result = await saveSessionPlanAction(input);
          if (!result.success) {
            setSaveStatus("error");
            setSaveError(result.error);
            return false;
          }

          lastSavedRevisionRef.current = Math.max(lastSavedRevisionRef.current, saveRevision);
          const previousStatus = planStatusRef.current;
          planStatusRef.current = result.data.status;
          setPlanStatus(result.data.status);
          if (previousStatus === "ready" && result.data.status === "draft") {
            setReadinessMissing(result.data.missingFields ?? []);
            setAutoDowngradeNotice(
              "Autosave cofnął status konspektu do szkicu. Brakujące wymagania są oznaczone przy polach."
            );
          }
          if (revisionRef.current === saveRevision) setSaveStatus("saved");
          return true;
        } catch (error: unknown) {
          setSaveStatus("error");
          setSaveError(getErrorMessage(error, "Nie udało się zapisać konspektu."));
          return false;
        } finally {
          savingRef.current = false;
          savePromiseRef.current = null;
          if (pendingSaveRef.current) {
            pendingSaveRef.current = false;
            timeoutRef.current = window.setTimeout(() => {
              void saveLatestRef.current();
            }, 0);
          }
        }
      })();
      savePromiseRef.current = task;
      return task;
    };
  }, [blocks, data.training.id, equipment, goal, notes]);

  async function flushSave(): Promise<boolean> {
    if (!data.canEdit) return true;
    const hadPendingTimeout = timeoutRef.current !== null;
    if (hadPendingTimeout) {
      window.clearTimeout(timeoutRef.current!);
      timeoutRef.current = null;
    }

    if (savePromiseRef.current) {
      const inFlightOk = await savePromiseRef.current;
      if (!inFlightOk) return false;
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    }

    if (hadPendingTimeout || lastSavedRevisionRef.current !== revisionRef.current) {
      return await saveLatestRef.current();
    }

    return saveStatus !== "error";
  }

  async function handleExportPdf() {
    if (exportingPdf) return;
    const printUrl = `/trener/${data.training.id}/konspekt/druk?drukuj=1`;
    if (!data.canEdit) {
      router.push(printUrl);
      return;
    }

    setExportingPdf(true);
    try {
      const saved = await flushSave();
      if (saved) router.push(printUrl);
    } finally {
      setExportingPdf(false);
    }
  }

  const trainingDuration = getTrainingDuration(
    data.training.startTime,
    data.training.endTime
  );
  const totalMinutes = blocks.reduce(
    (total, block) => total + (block.durationMin ?? 0),
    0
  );

  function markChanged() {
    revisionRef.current += 1;
    setRevision(revisionRef.current);
    setSaveError(null);
    setReadyError(null);
    setReadinessMissing([]);
  }

  function updateBlock(id: string, changes: Partial<SessionPlanEditorBlock>) {
    setBlocks((current) =>
      current.map((block) => (block.id === id ? { ...block, ...changes } : block))
    );
    markChanged();
  }

  function moveBlock(id: string, direction: -1 | 1) {
    setBlocks((current) => {
      const block = current.find((item) => item.id === id);
      if (!block) return current;
      const group = current
        .filter((item) => item.part === block.part)
        .sort((left, right) => left.position - right.position);
      const index = group.findIndex((item) => item.id === id);
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= group.length) return current;
      const [moved] = group.splice(index, 1);
      group.splice(nextIndex, 0, moved);
      const positions = new Map(group.map((item, position) => [item.id, position]));
      return current.map((item) =>
        item.part === block.part
          ? { ...item, position: positions.get(item.id) ?? item.position }
          : item
      );
    });
    markChanged();
  }

  function removeBlock(id: string) {
    setBlocks((current) => {
      const removed = current.find((item) => item.id === id);
      if (!removed) return current;
      return current
        .filter((item) => item.id !== id)
        .map((item) => {
          if (item.part !== removed.part || item.position < removed.position) return item;
          return { ...item, position: item.position - 1 };
        });
    });
    markChanged();
  }

  function addBlock(part: SessionPlanPartKey) {
    const partBlocks = blocks.filter((block) => block.part === part);
    const nextBlock: SessionPlanEditorBlock = {
      id: crypto.randomUUID(),
      part,
      position: partBlocks.length,
      exerciseId: null,
      title: "Nowe ćwiczenie",
      durationMin: null,
      description: null,
      organization: null,
      coachingPoints: null,
    };
    setBlocks((current) => [...current, nextBlock]);
    markChanged();
  }

  async function handleMarkReady() {
    if (!data.canEdit || markingReady || saveStatus === "saving") return;
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    setMarkingReady(true);
    setReadyError(null);
    setReadinessMissing([]);
    setSaveError(null);
    setSaveStatus("saving");

    try {
      const saveResult = await saveSessionPlanAction(
        toSaveInput(data.training.id, goal, equipment, notes, blocks)
      );
      if (!saveResult.success) {
        setSaveStatus("error");
        setSaveError(saveResult.error);
        return;
      }

      lastSavedRevisionRef.current = revisionRef.current;
      const previousStatus = planStatusRef.current;
      planStatusRef.current = saveResult.data.status;
      setPlanStatus(saveResult.data.status);
      setSaveStatus("saved");
      if (previousStatus === "ready" && saveResult.data.status === "draft") {
        setReadinessMissing(saveResult.data.missingFields ?? []);
        setAutoDowngradeNotice(
          "Autosave cofnął status konspektu do szkicu. Brakujące wymagania są oznaczone przy polach."
        );
      }
      if (saveResult.data.missingFields?.length) {
        setReadyError("Uzupełnij wymagane pola oznaczone poniżej.");
        return;
      }

      const readyResult = await markSessionPlanReadyAction(data.training.id);
      if (!readyResult.success) {
        setReadinessMissing(readyResult.missingFields ?? []);
        setReadyError(readyResult.error);
        return;
      }

      const readyStatus: SessionPlanStatus = readyResult.data.status;
      planStatusRef.current = readyStatus;
      setPlanStatus(readyStatus);
      setReadinessMissing([]);
      setReadyError(null);
      setAutoDowngradeNotice(null);
    } catch (error: unknown) {
      setSaveStatus("error");
      setReadyError(getErrorMessage(error, "Nie udało się oznaczyć konspektu jako gotowy."));
    } finally {
      setMarkingReady(false);
    }
  }

  useEffect(() => {
    if (!data.canEdit || revision === 0) return;
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => {
      void saveLatestRef.current();
    }, 1500);

    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, [blocks, data.canEdit, data.training.id, equipment, goal, notes, revision]);

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    },
    []
  );

  const fieldClassName =
    "min-h-11 w-full min-w-0 rounded-md border-2 border-foreground/20 bg-background px-3 py-2 text-sm outline-none focus:border-foreground disabled:opacity-70";

  return (
    <div className="mx-auto max-w-3xl min-w-0 space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href={`/trener/${data.training.id}`}>Wróć do jednostki</BackLink>
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-10 items-center gap-2 font-mono text-xs text-muted-foreground"
        >
          {saveStatus === "saving" ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Zapisywanie…
            </>
          ) : saveStatus === "saved" ? (
            <>
              <Check className="size-4 text-primary" aria-hidden="true" />
              Zapisano
            </>
          ) : (
            "Nie zapisano"
          )}
        </div>
      </div>

      <header className="print-card min-w-0 rounded-md border-2 border-foreground/20 bg-card p-4">
        <div className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-xs text-muted-foreground">
          <span className="font-bold uppercase text-foreground">
            {data.training.teamName}
            {data.training.ageGroup ? ` · ${data.training.ageGroup}` : ""}
          </span>
          <span>{formatTrainingDate(data.training.date)}</span>
          {data.training.startTime && (
            <span>
              {data.training.startTime.slice(0, 5)}
              {data.training.endTime ? `–${data.training.endTime.slice(0, 5)}` : ""}
            </span>
          )}
        </div>
        <h1 className="mt-2 break-words font-heading text-2xl uppercase tracking-tight">
          {data.training.topic || "Konspekt treningu"}
        </h1>
      </header>

      {!data.canEdit && (
        <p className="rounded-md border-2 border-foreground/20 bg-muted p-3 font-mono text-xs">
          Tylko do odczytu
        </p>
      )}

      <section className="grid min-w-0 gap-3 rounded-md border-2 border-foreground/20 bg-card p-4">
        <label className="font-heading text-sm uppercase tracking-wide">
          Cel treningu
          <textarea
            rows={2}
            maxLength={500}
            disabled={!data.canEdit || markingReady}
            value={goal}
            onChange={(event) => {
              setGoal(event.target.value);
              markChanged();
            }}
            className={`${fieldClassName} mt-1 resize-y`}
          />
          {readinessMissing.includes("cel") && (
            <span className="mt-1 block font-mono text-xs text-destructive">
              Uzupełnij cel konspektu.
            </span>
          )}
        </label>
        <label className="font-heading text-sm uppercase tracking-wide">
          Sprzęt
          <textarea
            rows={2}
            maxLength={500}
            disabled={!data.canEdit || markingReady}
            value={equipment}
            onChange={(event) => {
              setEquipment(event.target.value);
              markChanged();
            }}
            className={`${fieldClassName} mt-1 resize-y`}
          />
          {readinessMissing.includes("sprzęt") && (
            <span className="mt-1 block font-mono text-xs text-destructive">
              Uzupełnij sprzęt.
            </span>
          )}
        </label>
        <label className="font-heading text-sm uppercase tracking-wide">
          Notatki
          <textarea
            rows={3}
            maxLength={2000}
            disabled={!data.canEdit || markingReady}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value);
              markChanged();
            }}
            className={`${fieldClassName} mt-1 resize-y`}
          />
        </label>
      </section>

      <div className="rounded-md border-2 border-foreground/20 bg-card p-3 font-mono text-sm">
        <p>
          Suma czasu: <strong>{totalMinutes} min</strong>
          {trainingDuration !== null && <> / {trainingDuration} min treningu</>}
        </p>
        {trainingDuration !== null && totalMinutes > trainingDuration && (
          <p className="mt-2 rounded-md border-2 border-bib bg-bib/20 p-2 text-sm text-foreground">
            Suma bloków przekracza długość treningu. Możesz nadal zapisać konspekt.
          </p>
        )}
      </div>

      {saveError && (
        <p role="alert" className="rounded-md border-2 border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {saveError}
        </p>
      )}

      {autoDowngradeNotice && (
        <p role="alert" className="rounded-md border-2 border-bib bg-bib/20 p-3 text-sm text-foreground">
          {autoDowngradeNotice}
        </p>
      )}

      {SESSION_PLAN_PARTS.map((part) => (
        <SessionPlanPart
          key={part}
          part={part}
          title={PART_TITLES[part]}
          blocks={blocks
            .filter((block) => block.part === part)
            .sort((left, right) => left.position - right.position)}
          canEdit={data.canEdit && !markingReady}
          canAdd={blocks.length < 30}
          missingDuration={readinessMissing.includes("czas każdego bloku")}
          missingMessage={
            readinessMissing.includes(`blok: ${part}`)
              ? "Dodaj blok do tej części."
              : part === "wstepna" &&
                  readinessMissing.includes("co najmniej jeden blok") &&
                  blocks.length === 0
                ? "Dodaj co najmniej jeden blok."
                : undefined
          }
          onAdd={addBlock}
          onChange={updateBlock}
          onMove={moveBlock}
          onRemove={removeBlock}
        />
      ))}

      {data.canEdit && (
        <div className="flex flex-col items-start gap-2 border-t-2 border-foreground/15 pt-4">
          <span className="font-mono text-xs text-muted-foreground" aria-label="Status konspektu">
            Status: {planStatus === "ready" ? "gotowy" : "szkic"}
          </span>
          <Button
            type="button"
            disabled={markingReady || saveStatus === "saving"}
            onClick={() => void handleMarkReady()}
            className="min-h-11 border-2 border-foreground font-heading uppercase shadow-[2px_2px_0_0_var(--foreground)]"
          >
            {markingReady ? "Oznaczanie…" : "Oznacz jako gotowy"}
          </Button>
          {readyError && (
            <p role="alert" className="font-mono text-xs text-destructive">
              {readyError}
            </p>
          )}
        </div>
      )}

      <div className="flex">
        <ActionChip
          type="button"
          disabled={exportingPdf || markingReady}
          onClick={() => void handleExportPdf()}
          className="min-h-10"
        >
          {exportingPdf ? "Zapisywanie…" : "Eksportuj PDF"}
        </ActionChip>
      </div>
    </div>
  );
}
