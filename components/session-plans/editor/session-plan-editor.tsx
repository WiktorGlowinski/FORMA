"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, ChevronDown, FileText, LoaderCircle, MoreHorizontal, Plus } from "lucide-react";
import {
  applyTemplateAction,
  getSessionPlanForTrainingAction,
  listExercisesAction,
  listTemplatesAction,
  markSessionPlanReadyAction,
  saveAsTemplateAction,
  saveSessionPlanAction,
} from "@/app/actions/session-plans";
import { SessionPlanPart } from "@/components/session-plans/editor/session-plan-part";
import { ExercisePicker } from "@/components/session-plans/library/exercise-picker";
import { ImportDialog } from "@/components/session-plans/import/import-dialog";
import { ActionChip } from "@/components/ui/action-chip";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { SheetDialog } from "@/components/ui/sheet-dialog";
import { LoadingRegion } from "@/components/ui/skeleton";
import { SkeletonListRow } from "@/components/skeletons";
import { formatTrainingDate } from "@/components/coach/data";
import { getErrorMessage } from "@/lib/error-message";
import {
  DEFAULT_EQUIPMENT_ITEMS,
  MAX_EQUIPMENT_ITEMS,
  MAX_EQUIPMENT_NAME_LENGTH,
  MAX_EQUIPMENT_QTY,
} from "@/lib/session-plan-equipment";
import {
  SESSION_PLAN_PARTS,
  type EquipmentItem,
  type Exercise,
  type SessionPlanEditorBlock,
  type SessionPlanEditorData,
  type SessionPlanPart as SessionPlanPartKey,
  type SaveSessionPlanInput,
  type SessionPlanStatus,
  type SessionPlanTemplate,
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

function parseOptionalPositiveInt(raw: string, max: number): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return null;
  return parsed;
}

function toSaveInput(
  trainingId: string,
  goal: string,
  equipment: string,
  notes: string,
  gameObjective: string,
  gamePrinciples: string,
  actions: string,
  sessionNumber: string,
  playerCount: string,
  equipmentItems: EquipmentItem[],
  blocks: SessionPlanEditorBlock[]
): SaveSessionPlanInput {
  return {
    trainingId,
    goal: goal || null,
    equipment: equipment || null,
    notes: notes || null,
    gameObjective: gameObjective || null,
    gamePrinciples: gamePrinciples || null,
    actions: actions || null,
    sessionNumber: parseOptionalPositiveInt(sessionNumber, 999),
    playerCount: parseOptionalPositiveInt(playerCount, 60),
    equipmentItems,
    blocks: blocks.map((block) => ({
      part: block.part,
      position: block.position,
      exerciseId: block.exerciseId,
      title: block.title,
      durationMin: block.durationMin,
      description: block.description,
      organization: block.organization,
      coachingPoints: block.coachingPoints,
      imagePath: block.imagePath ?? null,
      diagram: block.diagram ?? null,
    })),
  };
}

export function SessionPlanEditor({
  data,
  hasAiConsent = false,
}: {
  data: SessionPlanEditorData;
  hasAiConsent?: boolean;
}) {
  const router = useRouter();
  const isPzpnProfile = data.programProfile === "pzpn";
  const [goal, setGoal] = useState(data.plan.goal ?? "");
  const [equipment, setEquipment] = useState(data.plan.equipment ?? "");
  const [notes, setNotes] = useState(data.plan.notes ?? "");
  const [gameObjective, setGameObjective] = useState(data.plan.gameObjective ?? "");
  const [gamePrinciples, setGamePrinciples] = useState(data.plan.gamePrinciples ?? "");
  const [actions, setActions] = useState(data.plan.actions ?? "");
  const [sessionNumber, setSessionNumber] = useState(
    data.plan.sessionNumber ? String(data.plan.sessionNumber) : ""
  );
  const [playerCount, setPlayerCount] = useState(
    data.plan.playerCount ? String(data.plan.playerCount) : ""
  );
  const [equipmentItems, setEquipmentItems] = useState<EquipmentItem[]>(
    data.plan.equipmentItems ?? []
  );
  const [customEquipmentName, setCustomEquipmentName] = useState("");
  const [showMoreDetails, setShowMoreDetails] = useState(
    isPzpnProfile ||
      Boolean(
        data.plan.gameObjective ||
          data.plan.gamePrinciples ||
          data.plan.actions ||
          data.plan.sessionNumber ||
          data.plan.playerCount
      )
  );
  const [blocks, setBlocks] = useState(data.plan.blocks);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [planStatus, setPlanStatus] = useState(data.plan.status);
  const [readinessMissing, setReadinessMissing] = useState<string[]>([]);
  const [readyError, setReadyError] = useState<string | null>(null);
  const [autoDowngradeNotice, setAutoDowngradeNotice] = useState<string | null>(null);
  const [markingReady, setMarkingReady] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const planIdRef = useRef<string | null>(data.plan.id ?? null);

  // Punkt 2: biblioteka ćwiczeń w edytorze
  const [libraryPart, setLibraryPart] = useState<SessionPlanPartKey | null>(null);
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [loadingExercises, setLoadingExercises] = useState(false);
  const [exercisesError, setExercisesError] = useState<string | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);

  // Punkt 3: szablony w edytorze
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateSaveError, setTemplateSaveError] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [loadTemplateOpen, setLoadTemplateOpen] = useState(false);
  const [templates, setTemplates] = useState<SessionPlanTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [confirmTemplate, setConfirmTemplate] = useState<SessionPlanTemplate | null>(null);
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const moreActionsRef = useRef<HTMLDivElement | null>(null);
  const moreActionsButtonRef = useRef<HTMLButtonElement | null>(null);
  const loadTemplateButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!moreActionsOpen) return;
    function handleOutside(event: MouseEvent) {
      if (moreActionsRef.current && !moreActionsRef.current.contains(event.target as Node)) {
        setMoreActionsOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreActionsOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [moreActionsOpen]);

  const [revision, setRevision] = useState(0);
  const revisionRef = useRef(0);
  const lastSavedRevisionRef = useRef(0);
  const planStatusRef = useRef(data.plan.status);
  const savingRef = useRef(false);
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const pendingSaveRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const latestInputRef = useRef(
    toSaveInput(
      data.training.id,
      goal,
      equipment,
      notes,
      gameObjective,
      gamePrinciples,
      actions,
      sessionNumber,
      playerCount,
      equipmentItems,
      blocks
    )
  );
  const saveLatestRef = useRef<() => Promise<boolean>>(async () => true);
  useEffect(() => {
    latestInputRef.current = toSaveInput(
      data.training.id,
      goal,
      equipment,
      notes,
      gameObjective,
      gamePrinciples,
      actions,
      sessionNumber,
      playerCount,
      equipmentItems,
      blocks
    );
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
          planIdRef.current = result.data.id;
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
  }, [
    actions,
    blocks,
    data.training.id,
    equipment,
    equipmentItems,
    gameObjective,
    gamePrinciples,
    goal,
    notes,
    playerCount,
    sessionNumber,
  ]);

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
    setStatusNotice(null);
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
      imagePath: null,
      imageUrl: null,
      diagram: null,
    };
    setBlocks((current) => [...current, nextBlock]);
    markChanged();
  }

  async function openLibrary(part: SessionPlanPartKey) {
    if (!data.canEdit || blocks.length >= 30) return;
    setLibraryPart(part);
    setSelectedExerciseId(null);
    setExercisesError(null);
    if (exercises !== null || loadingExercises) return;

    setLoadingExercises(true);
    try {
      const result = await listExercisesAction({});
      if (!result.success) {
        setExercisesError(result.error);
      } else {
        setExercises(result.data);
      }
    } catch (error: unknown) {
      setExercisesError(getErrorMessage(error, "Nie udało się pobrać biblioteki ćwiczeń."));
    } finally {
      setLoadingExercises(false);
    }
  }

  function handleSelectExercise(exercise: Exercise) {
    if (!libraryPart || blocks.length >= 30) return;
    const targetPart = libraryPart;
    setSelectedExerciseId(exercise.id);
    setBlocks((current) => {
      const partCount = current.filter((block) => block.part === targetPart).length;
      const nextBlock: SessionPlanEditorBlock = {
        id: crypto.randomUUID(),
        part: targetPart,
        position: partCount,
        exerciseId: exercise.id,
        title: exercise.title,
        durationMin: exercise.defaultDurationMin,
        description: exercise.description,
        organization: exercise.organization,
        coachingPoints: exercise.coachingPoints,
        imagePath: exercise.imagePath ?? null,
        imageUrl: exercise.imageUrl ?? null,
        diagram: exercise.diagram ?? null,
      };
      return [...current, nextBlock];
    });
    markChanged();
    setLibraryPart(null);
  }

  async function handleOpenSaveTemplate() {
    if (!data.canEdit || savingTemplate) return;
    setTemplateSaveError(null);
    setStatusNotice(null);
    const saved = await flushSave();
    if (!saved) return;
    if (!planIdRef.current) {
      setSaveStatus("error");
      setSaveError("Najpierw zapisz konspekt, aby utworzyć szablon.");
      return;
    }
    setTemplateName("");
    setSaveTemplateOpen(true);
  }

  async function handleSaveTemplateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = templateName.trim();
    if (trimmed.length < 2) {
      setTemplateSaveError("Nazwa szablonu musi mieć co najmniej 2 znaki.");
      return;
    }
    if (!planIdRef.current) {
      setTemplateSaveError("Nie udało się ustalić identyfikatora konspektu.");
      return;
    }

    setSavingTemplate(true);
    setTemplateSaveError(null);
    try {
      const result = await saveAsTemplateAction(planIdRef.current, trimmed);
      if (!result.success) {
        setTemplateSaveError(result.error);
        return;
      }
      setSaveTemplateOpen(false);
      setTemplateName("");
      setStatusNotice(`Zapisano szablon „${result.data.name}”.`);
    } catch (error: unknown) {
      setTemplateSaveError(getErrorMessage(error, "Nie udało się zapisać szablonu."));
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleOpenLoadTemplate() {
    if (!data.canEdit || loadingTemplates) return;
    setLoadTemplateOpen(true);
    setConfirmTemplate(null);
    setTemplatesError(null);
    setLoadingTemplates(true);
    try {
      const result = await listTemplatesAction();
      if (!result.success) {
        setTemplatesError(result.error);
        return;
      }
      setTemplates(result.data);
    } catch (error: unknown) {
      setTemplatesError(getErrorMessage(error, "Nie udało się pobrać szablonów."));
    } finally {
      setLoadingTemplates(false);
    }
  }

  function requestApplyTemplate(template: SessionPlanTemplate) {
    const hasContent = blocks.length > 0 || goal.trim().length > 0;
    if (hasContent) {
      setConfirmTemplate(template);
      return;
    }
    void handleApplyTemplate(template);
  }

  async function refreshPlanState(fallbackId?: string) {
    const refreshed = await getSessionPlanForTrainingAction(data.training.id);
    if (!refreshed.success) return refreshed;
    planIdRef.current = refreshed.data.plan.id ?? fallbackId ?? null;
    planStatusRef.current = refreshed.data.plan.status;
    setGoal(refreshed.data.plan.goal ?? "");
    setEquipment(refreshed.data.plan.equipment ?? "");
    setNotes(refreshed.data.plan.notes ?? "");
    setGameObjective(refreshed.data.plan.gameObjective ?? "");
    setGamePrinciples(refreshed.data.plan.gamePrinciples ?? "");
    setActions(refreshed.data.plan.actions ?? "");
    setSessionNumber(
      refreshed.data.plan.sessionNumber ? String(refreshed.data.plan.sessionNumber) : ""
    );
    setPlayerCount(
      refreshed.data.plan.playerCount ? String(refreshed.data.plan.playerCount) : ""
    );
    setEquipmentItems(refreshed.data.plan.equipmentItems ?? []);
    setBlocks(refreshed.data.plan.blocks);
    setPlanStatus(refreshed.data.plan.status);
    setReadinessMissing([]);
    setReadyError(null);
    setSaveError(null);
    setAutoDowngradeNotice(null);
    lastSavedRevisionRef.current = revisionRef.current;
    setSaveStatus("saved");
    return refreshed;
  }

  async function handleImported({ exercisesAdded }: { exercisesAdded: number }) {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    const refreshed = await refreshPlanState();
    setImportOpen(false);
    if (refreshed.success) {
      setStatusNotice(
        exercisesAdded > 0
          ? `Zaimportowano konspekt jako szkic (dodano do biblioteki: ${exercisesAdded}).`
          : "Zaimportowano konspekt jako szkic."
      );
    }
  }

  async function handleApplyTemplate(template: SessionPlanTemplate) {
    if (applyingTemplate) return;
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setApplyingTemplate(true);
    setTemplatesError(null);
    try {
      const applyResult = await applyTemplateAction(data.training.id, template.id);
      if (!applyResult.success) {
        setTemplatesError(applyResult.error);
        return;
      }
      const refreshed = await refreshPlanState(applyResult.data.id);
      if (!refreshed.success) {
        setTemplatesError(refreshed.error);
        return;
      }
      setConfirmTemplate(null);
      setLoadTemplateOpen(false);
      setStatusNotice(`Wczytano szablon „${template.name}”.`);
    } catch (error: unknown) {
      setTemplatesError(getErrorMessage(error, "Nie udało się wczytać szablonu."));
    } finally {
      setApplyingTemplate(false);
    }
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
        toSaveInput(
          data.training.id,
          goal,
          equipment,
          notes,
          gameObjective,
          gamePrinciples,
          actions,
          sessionNumber,
          playerCount,
          equipmentItems,
          blocks
        )
      );
      if (!saveResult.success) {
        setSaveStatus("error");
        setSaveError(saveResult.error);
        return;
      }

      lastSavedRevisionRef.current = revisionRef.current;
      planIdRef.current = saveResult.data.id;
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
  }, [
    actions,
    blocks,
    data.canEdit,
    data.training.id,
    equipment,
    equipmentItems,
    gameObjective,
    gamePrinciples,
    goal,
    notes,
    playerCount,
    revision,
    sessionNumber,
  ]);

  function toggleEquipmentItem(name: string) {
    setEquipmentItems((current) => {
      const exists = current.some((item) => item.name === name);
      if (exists) return current.filter((item) => item.name !== name);
      if (current.length >= MAX_EQUIPMENT_ITEMS) return current;
      return [...current, { name, qty: null }];
    });
    markChanged();
  }

  function updateEquipmentQty(name: string, rawQty: string) {
    const qty = parseOptionalPositiveInt(rawQty, MAX_EQUIPMENT_QTY);
    setEquipmentItems((current) =>
      current.map((item) => (item.name === name ? { ...item, qty } : item))
    );
    markChanged();
  }

  function handleAddCustomEquipment() {
    const trimmed = customEquipmentName.trim().slice(0, MAX_EQUIPMENT_NAME_LENGTH);
    if (!trimmed) return;
    if (equipmentItems.some((item) => item.name.toLocaleLowerCase("pl") === trimmed.toLocaleLowerCase("pl"))) {
      setCustomEquipmentName("");
      return;
    }
    if (equipmentItems.length >= MAX_EQUIPMENT_ITEMS) return;
    setEquipmentItems((current) => [...current, { name: trimmed, qty: null }]);
    setCustomEquipmentName("");
    markChanged();
  }

  const allEquipmentNames = [
    ...DEFAULT_EQUIPMENT_ITEMS,
    ...equipmentItems
      .map((item) => item.name)
      .filter((name) => !(DEFAULT_EQUIPMENT_ITEMS as readonly string[]).includes(name)),
  ];

  const fieldClassName =
    "min-h-11 w-full min-w-0 rounded-md border-2 border-foreground/20 bg-background px-3 py-2 text-base outline-none focus:border-foreground disabled:opacity-70 sm:text-sm";

  const modelFieldsContent = (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="sm:col-span-2 font-heading text-sm uppercase tracking-wide">
        Cel gry
        <textarea
          rows={2}
          maxLength={500}
          disabled={!data.canEdit || markingReady}
          value={gameObjective}
          onChange={(event) => {
            setGameObjective(event.target.value);
            markChanged();
          }}
          className={`${fieldClassName} mt-1 resize-y`}
        />
        {readinessMissing.includes("cel gry") && (
          <span className="mt-1 block font-mono text-xs text-destructive">
            Uzupełnij cel gry.
          </span>
        )}
      </label>
      <label className="sm:col-span-2 font-heading text-sm uppercase tracking-wide">
        Zasady gry
        <textarea
          rows={2}
          maxLength={500}
          disabled={!data.canEdit || markingReady}
          value={gamePrinciples}
          onChange={(event) => {
            setGamePrinciples(event.target.value);
            markChanged();
          }}
          className={`${fieldClassName} mt-1 resize-y`}
        />
      </label>
      <label className="sm:col-span-2 font-heading text-sm uppercase tracking-wide">
        Działania
        <textarea
          rows={2}
          maxLength={500}
          disabled={!data.canEdit || markingReady}
          value={actions}
          onChange={(event) => {
            setActions(event.target.value);
            markChanged();
          }}
          className={`${fieldClassName} mt-1 resize-y`}
        />
        {readinessMissing.includes("działania") && (
          <span className="mt-1 block font-mono text-xs text-destructive">
            Uzupełnij działania.
          </span>
        )}
      </label>
      <label className="font-heading text-sm uppercase tracking-wide">
        Nr zajęć
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={999}
          step={1}
          disabled={!data.canEdit || markingReady}
          value={sessionNumber}
          onChange={(event) => {
            setSessionNumber(event.target.value);
            markChanged();
          }}
          className={`${fieldClassName} mt-1 font-mono`}
        />
      </label>
      <label className="font-heading text-sm uppercase tracking-wide">
        Liczba zawodników
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={60}
          step={1}
          disabled={!data.canEdit || markingReady}
          value={playerCount}
          placeholder={
            data.training.activePlayerCount !== null && data.training.activePlayerCount !== undefined
              ? String(data.training.activePlayerCount)
              : undefined
          }
          onChange={(event) => {
            setPlayerCount(event.target.value);
            markChanged();
          }}
          className={`${fieldClassName} mt-1 font-mono`}
        />
        {data.training.activePlayerCount !== null && data.training.activePlayerCount !== undefined && (
          <span className="mt-1 block font-mono text-xs font-normal normal-case text-muted-foreground">
            Aktywnych w drużynie: {data.training.activePlayerCount}
          </span>
        )}
      </label>
    </div>
  );

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    },
    []
  );

  return (
    <div className="mx-auto max-w-3xl min-w-0 space-y-5 pb-20 sm:pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href={`/trener/${data.training.id}`}>Wróć do jednostki</BackLink>
        <div
          role="status"
          aria-live="polite"
          className="hidden min-h-10 items-center gap-2 font-mono text-xs text-muted-foreground sm:flex"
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
          ) : saveStatus === "error" ? (
            <span className="text-destructive">Błąd zapisu</span>
          ) : (
            "Nie zapisano"
          )}
        </div>
      </div>

      <header className="print-card min-w-0 rounded-2xl border-2 border-foreground/20 bg-card p-4">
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
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          Asystent:{" "}
          <span className="font-bold text-foreground">
            {data.training.assistantCoachName || "—"}
          </span>
        </p>
      </header>

      <div className="flex items-center gap-2 sm:hidden">
        <Button
          type="button"
          disabled={exportingPdf || markingReady}
          onClick={() => void handleExportPdf()}
          className="min-h-11 flex-1 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)]"
        >
          {exportingPdf ? "Zapisywanie…" : "Eksportuj PDF"}
        </Button>
        {data.canEdit && (
          <div ref={moreActionsRef} className="relative">
            <button
              ref={moreActionsButtonRef}
              type="button"
              aria-expanded={moreActionsOpen}
              aria-haspopup="menu"
              onClick={() => setMoreActionsOpen((open) => !open)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase tracking-wide hover:border-foreground"
            >
              <MoreHorizontal className="size-4" aria-hidden="true" />
              Więcej
            </button>
            {moreActionsOpen && (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-56 rounded-xl border-2 border-foreground bg-card p-1.5 shadow-[4px_4px_0_0_var(--foreground)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={markingReady || exportingPdf}
                  onClick={() => {
                    moreActionsButtonRef.current?.focus();
                    setMoreActionsOpen(false);
                    setImportOpen(true);
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left font-heading text-xs uppercase hover:bg-muted disabled:opacity-50"
                >
                  <FileText className="size-4 shrink-0" aria-hidden="true" />
                  Importuj konspekt
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={loadingTemplates || applyingTemplate || markingReady}
                  onClick={() => {
                    moreActionsButtonRef.current?.focus();
                    setMoreActionsOpen(false);
                    void handleOpenLoadTemplate();
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left font-heading text-xs uppercase hover:bg-muted disabled:opacity-50"
                >
                  <BookOpen className="size-4 shrink-0" aria-hidden="true" />
                  Wczytaj szablon
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={savingTemplate || markingReady || exportingPdf}
                  onClick={() => {
                    moreActionsButtonRef.current?.focus();
                    setMoreActionsOpen(false);
                    void handleOpenSaveTemplate();
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left font-heading text-xs uppercase hover:bg-muted disabled:opacity-50"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  Zapisz jako szablon
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {!data.canEdit && (
        <p className="rounded-md border-2 border-foreground/20 bg-muted p-3 font-mono text-xs">
          Tylko do odczytu
        </p>
      )}

      <section className="grid min-w-0 gap-3 rounded-2xl border-2 border-foreground/20 bg-card p-4">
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
        <div className="space-y-2 border-t-2 border-foreground/15 pt-3">
          {isPzpnProfile ? (
            <>
              <h2 className="font-heading text-sm uppercase tracking-wide text-primary">
                Model gry
              </h2>
              {modelFieldsContent}
            </>
          ) : (
            <>
              <button
                type="button"
                aria-expanded={showMoreDetails}
                onClick={() => setShowMoreDetails((value) => !value)}
                className="flex min-h-11 items-center gap-2 font-heading text-xs uppercase tracking-wide text-primary sm:min-h-10"
              >
                <ChevronDown
                  className={`size-4 transition-transform ${showMoreDetails ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
                Więcej szczegółów
              </button>
              {showMoreDetails && modelFieldsContent}
            </>
          )}
        </div>

        <div className="space-y-3 border-t-2 border-foreground/15 pt-3">
          <h2 className="font-heading text-sm uppercase tracking-wide">Przybory</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {allEquipmentNames.map((name) => {
              const selected = equipmentItems.find((item) => item.name === name);
              const isSelected = Boolean(selected);
              return (
                <div
                  key={name}
                  className={`flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-md border-2 px-2 py-1 ${
                    isSelected ? "border-foreground bg-primary/10" : "border-foreground/15 bg-background"
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    disabled={!data.canEdit || markingReady}
                    onClick={() => toggleEquipmentItem(name)}
                    className="min-h-11 min-w-0 flex-1 truncate text-left text-xs font-semibold leading-tight disabled:opacity-70"
                  >
                    {name}
                  </button>
                  {isSelected && (
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_EQUIPMENT_QTY}
                      step={1}
                      disabled={!data.canEdit || markingReady}
                      aria-label={`Liczba: ${name}`}
                      placeholder="Szt."
                      value={selected?.qty ?? ""}
                      onChange={(event) => updateEquipmentQty(name, event.target.value)}
                      className="min-h-9 w-14 shrink-0 rounded border-2 border-foreground/20 bg-card px-1.5 py-1 text-center font-mono text-base focus:border-foreground focus:outline-none sm:text-sm"
                    />
                  )}
                </div>
              );
            })}
          </div>
          {data.canEdit && equipmentItems.length < MAX_EQUIPMENT_ITEMS && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={MAX_EQUIPMENT_NAME_LENGTH}
                value={customEquipmentName}
                onChange={(event) => setCustomEquipmentName(event.target.value)}
                placeholder="Nazwa własnego przyboru"
                aria-label="Nazwa własnego przyboru"
                className="min-h-11 min-w-0 flex-1 rounded-md border-2 border-foreground/20 bg-background px-3 py-1.5 text-base focus:border-foreground focus:outline-none sm:min-h-10 sm:text-sm"
              />
              <button
                type="button"
                disabled={!customEquipmentName.trim() || markingReady}
                onClick={handleAddCustomEquipment}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase tracking-wide hover:border-foreground disabled:opacity-50 sm:min-h-10"
              >
                <Plus className="size-4" aria-hidden="true" />
                Dodaj własny przybór
              </button>
            </div>
          )}
        </div>

        <label className="font-heading text-sm uppercase tracking-wide">
          Sprzęt (Inne)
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

      <div className="rounded-2xl border-2 border-foreground/20 bg-card p-3 font-mono text-sm">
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
          onAddFromLibrary={openLibrary}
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

      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        <ActionChip
          type="button"
          disabled={exportingPdf || markingReady}
          onClick={() => void handleExportPdf()}
          className="min-h-10"
        >
          {exportingPdf ? "Zapisywanie…" : "Eksportuj PDF"}
        </ActionChip>
        {data.canEdit && (
          <>
            <button
              type="button"
              disabled={savingTemplate || markingReady || exportingPdf}
              onClick={() => void handleOpenSaveTemplate()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase tracking-wide hover:border-foreground disabled:opacity-50"
            >
              Zapisz jako szablon
            </button>
            <button
              ref={loadTemplateButtonRef}
              type="button"
              disabled={applyingTemplate || markingReady}
              onClick={() => void handleOpenLoadTemplate()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase tracking-wide hover:border-foreground disabled:opacity-50"
            >
              <BookOpen className="size-4" aria-hidden="true" />
              Wczytaj szablon
            </button>
            <button
              type="button"
              disabled={markingReady || exportingPdf}
              onClick={() => setImportOpen(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase tracking-wide hover:border-foreground disabled:opacity-50"
            >
              <FileText className="size-4" aria-hidden="true" />
              Importuj konspekt
            </button>
          </>
        )}
      </div>

      {importOpen && (
        <ImportDialog
          trainingId={data.training.id}
          programProfile={data.programProfile ?? "standard"}
          hasExistingContent={blocks.length > 0 || goal.trim().length > 0}
          hasAiConsent={hasAiConsent}
          onClose={() => setImportOpen(false)}
          onImported={handleImported}
        />
      )}

      {statusNotice && (
        <p role="status" className="font-mono text-xs text-plus">
          {statusNotice}
        </p>
      )}

      {libraryPart && (
        <SheetDialog
          title={`Dodaj z biblioteki: ${PART_TITLES[libraryPart]}`}
          titleId="exercise-picker-dialog-title"
          onClose={() => setLibraryPart(null)}
        >
          {loadingExercises ? (
            <LoadingRegion label="Ładowanie biblioteki…">
              <div className="space-y-2">
                {[0, 1, 2, 3].map((item) => <SkeletonListRow key={item} />)}
              </div>
            </LoadingRegion>
          ) : exercisesError ? (
            <p role="alert" className="font-mono text-xs text-destructive">
              {exercisesError}
            </p>
          ) : exercises && exercises.length === 0 ? (
            <p className="rounded-lg border-2 border-foreground/15 bg-background p-4 text-sm text-muted-foreground">
              Biblioteka klubu jest pusta. Ćwiczenia dodaje koordynator.
            </p>
          ) : (
            <ExercisePicker
              exercises={exercises ?? []}
              onSelect={handleSelectExercise}
              selectedId={selectedExerciseId}
            />
          )}
        </SheetDialog>
      )}

      {saveTemplateOpen && (
        <SheetDialog
          title="Zapisz jako szablon"
          titleId="save-template-dialog-title"
          maxWidthClassName="sm:max-w-md"
          closeDisabled={savingTemplate}
          onClose={() => setSaveTemplateOpen(false)}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={savingTemplate}
                onClick={() => setSaveTemplateOpen(false)}
                className="min-h-11 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase sm:min-h-10"
              >
                Anuluj
              </button>
              <Button
                type="submit"
                form="save-template-form"
                disabled={savingTemplate}
                className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10"
              >
                {savingTemplate ? "Zapisywanie…" : "Zapisz szablon"}
              </Button>
            </div>
          }
        >
          <form
            id="save-template-form"
            onSubmit={(event) => void handleSaveTemplateSubmit(event)}
            className="space-y-4"
          >
            <label className="block space-y-1 text-xs font-bold uppercase text-muted-foreground">
              Nazwa szablonu
              <input
                type="text"
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
                minLength={2}
                maxLength={120}
                required
                placeholder="np. Prowadzenie piłki U10"
                className="mt-1 block min-h-11 w-full rounded-md border-2 border-foreground/20 bg-background px-3 py-2 text-base normal-case text-foreground focus:border-foreground focus:outline-none sm:text-sm"
              />
            </label>

            {templateSaveError && (
              <p role="alert" className="font-mono text-xs text-destructive">
                {templateSaveError}
              </p>
            )}
          </form>
        </SheetDialog>
      )}

      {loadTemplateOpen && (
        <SheetDialog
          title="Wczytaj szablon"
          titleId="load-template-dialog-title"
          closeDisabled={applyingTemplate}
          returnFocusRef={loadTemplateButtonRef}
          onClose={() => {
            setConfirmTemplate(null);
            setLoadTemplateOpen(false);
          }}
          footer={
            confirmTemplate ? (
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={applyingTemplate}
                  onClick={() => setConfirmTemplate(null)}
                  className="min-h-11 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase sm:min-h-10"
                >
                  Anuluj
                </button>
                <Button
                  type="button"
                  disabled={applyingTemplate}
                  onClick={() => void handleApplyTemplate(confirmTemplate)}
                  className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10"
                >
                  {applyingTemplate ? "Wczytywanie…" : "Potwierdź"}
                </Button>
              </div>
            ) : undefined
          }
        >
          <div className="space-y-4">
            {templatesError && (
              <p role="alert" className="font-mono text-xs text-destructive">
                {templatesError}
              </p>
            )}

            {confirmTemplate ? (
              <div className="space-y-4">
                <p className="rounded-lg border-2 border-bib/50 bg-bib/10 p-4 text-sm text-foreground">
                  Szablon zastąpi obecną treść konspektu.
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  Wybrany szablon: {confirmTemplate.name}
                </p>
              </div>
            ) : loadingTemplates ? (
              <LoadingRegion label="Ładowanie szablonów…">
                <div className="space-y-2">
                  {[0, 1, 2, 3].map((item) => <SkeletonListRow key={item} />)}
                </div>
              </LoadingRegion>
            ) : templates.length === 0 ? (
              <p className="rounded-lg border-2 border-foreground/15 bg-background p-4 text-sm text-muted-foreground">
                Brak zapisanych szablonów.
              </p>
            ) : (
              <div className="space-y-2">
                {templates.map((template) => (
                  <article
                    key={template.id}
                    className="flex min-w-0 items-center gap-3 rounded-lg border-2 border-foreground/15 bg-background p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="font-heading text-lg uppercase leading-tight">
                        {template.name}
                      </h3>
                      {template.goal && (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {template.goal}
                        </p>
                      )}
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {template.blockCount}{" "}
                        {template.blockCount === 1
                          ? "blok"
                          : template.blockCount >= 2 && template.blockCount <= 4
                            ? "bloki"
                            : "bloków"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={applyingTemplate}
                      onClick={() => requestApplyTemplate(template)}
                      className="min-h-11 shrink-0 rounded-lg border-2 border-foreground bg-primary px-3 font-heading text-xs uppercase text-primary-foreground disabled:opacity-50 sm:min-h-10"
                    >
                      Wybierz
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
        </SheetDialog>
      )}

      <div
        role="status"
        aria-live="polite"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t-2 border-foreground/20 bg-card px-4 py-2 font-mono text-xs sm:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        {saveStatus === "saving" ? (
          <span className="inline-flex items-center gap-2 text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Zapisywanie…
          </span>
        ) : saveStatus === "saved" ? (
          <span className="inline-flex items-center gap-2 text-primary">
            <Check className="size-4" aria-hidden="true" />
            Zapisano
          </span>
        ) : saveStatus === "error" || saveError ? (
          <span className="truncate text-destructive">
            {saveError ?? "Błąd zapisu"}
          </span>
        ) : (
          <span className="text-muted-foreground">Nie zapisano</span>
        )}
        <span className="shrink-0 text-muted-foreground">{totalMinutes} min</span>
      </div>
    </div>
  );
}
