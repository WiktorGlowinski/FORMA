"use server";

import { createClient } from "@/lib/supabase-server";
import { getErrorMessage } from "@/lib/error-message";
import { recordAppEvent } from "@/lib/app-events";
import { isStaffRole } from "@/lib/access";
import { requestAiJson } from "@/lib/ai/provider";
import { AI_CONSENT_REQUIRED } from "@/lib/ai/config";
import { runSessionPlanAiImport } from "@/lib/session-plan-import/import-ai";
import type {
  AiImportedSessionPlan,
  ImportSessionPlanWithAiInput,
} from "@/lib/session-plan-import/validate-ai";
import {
  getSignedImageUrls,
  isValidImagePathForClub,
} from "@/lib/session-plan-images";
import {
  parseStoredDrillDiagram,
  validateDrillDiagram,
} from "@/lib/drill-diagram/validate";
import type { DrillDiagram } from "@/lib/drill-diagram/types";
import {
  MAX_EQUIPMENT_ITEMS,
  MAX_EQUIPMENT_NAME_LENGTH,
  MAX_EQUIPMENT_QTY,
} from "@/lib/session-plan-equipment";
import { validatePlanForReady } from "@/lib/training-program";
import { getWarsawDateString, hasTrainingEndedInWarsaw } from "@/lib/warsaw-time";
import {
  SESSION_PLAN_PARTS,
  type ActionResult,
  type ArchivedExercise,
  type CoachSessionPlanListItem,
  type DocumentationReadiness,
  type DocumentationReadinessRange,
  type EquipmentItem,
  type ExerciseId,
  type Exercise,
  type ExerciseFilters,
  type ImportSessionPlanDraft,
  type SaveExerciseInput,
  type SavedSessionPlanTemplate,
  type SavedSessionPlan,
  type SavedSessionPlanOutcome,
  type SaveSessionPlanInput,
  type SessionPlanId,
  type SessionPlanOutcome,
  type SessionPlanOutcomeRecord,
  type SessionPlanTemplate,
  type SessionPlanTemplateId,
  type SessionPlanEditorData,
  type SessionPlanBlockInput,
  type SessionPlanPart,
  type SessionPlanSummary,
  type SessionPlanStatus,
  type TrainingId,
  type TrainingSessionPlanStatuses,
  type TrainingSettings,
  type TrainingProgramProfile,
  type UpdateTrainingSettingsInput,
} from "@/lib/session-plan-types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface SessionPlanContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  clubId: string;
  role: string;
}

type SessionPlanContextResult =
  | { success: true; context: SessionPlanContext }
  | { success: false; error: string };

async function getSessionPlanContext(): Promise<SessionPlanContextResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Zaloguj się, aby wykonać tę operację." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("club_id, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile || profile.is_active === false || !isStaffRole(profile.role) || !profile.club_id) {
    return { success: false, error: "Brak aktywnego profilu pracownika." };
  }

  return {
    success: true,
    context: { supabase, userId: user.id, clubId: profile.club_id, role: profile.role },
  };
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function mapExercise(
  row: {
    id: string;
    title: string;
    description: string | null;
    organization: string | null;
    coaching_points: string | null;
    equipment: string | null;
    default_duration_min: number | null;
    age_groups: string[];
    themes: string[];
    visibility: "club" | "private";
    author_id: string | null;
    image_path: string | null;
    diagram?: unknown;
  },
  signedUrls?: Map<string, string>
): Exercise {
  const imagePath = row.image_path ?? null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    organization: row.organization,
    coachingPoints: row.coaching_points,
    equipment: row.equipment,
    defaultDurationMin: row.default_duration_min,
    ageGroups: row.age_groups,
    themes: row.themes,
    visibility: row.visibility,
    authorId: row.author_id,
    imagePath,
    imageUrl: imagePath ? (signedUrls?.get(imagePath) ?? null) : null,
    diagram: parseStoredDrillDiagram(row.diagram),
  };
}

function isOptionalText(value: unknown, maxLength: number): value is string | null {
  return value === null || (typeof value === "string" && value.length <= maxLength);
}

function isSessionPlanPart(value: unknown): value is SessionPlanPart {
  return typeof value === "string" && SESSION_PLAN_PARTS.includes(value as SessionPlanPart);
}

function isBlockInput(value: unknown): value is SessionPlanBlockInput {
  if (!value || typeof value !== "object") return false;
  const block = value as Record<string, unknown>;

  return (
    isSessionPlanPart(block.part) &&
    typeof block.position === "number" &&
    Number.isInteger(block.position) &&
    block.position >= 0 &&
    block.position <= 32767 &&
    (block.exerciseId === null ||
      (typeof block.exerciseId === "string" && UUID_PATTERN.test(block.exerciseId))) &&
    typeof block.title === "string" &&
    block.title.length >= 1 &&
    block.title.length <= 120 &&
    (block.durationMin === null ||
      (typeof block.durationMin === "number" &&
        Number.isInteger(block.durationMin) &&
        block.durationMin >= 1 &&
        block.durationMin <= 120)) &&
    isOptionalText(block.description, 2000) &&
    isOptionalText(block.organization, 1000) &&
    isOptionalText(block.coachingPoints, 1000)
  );
}

function isOptionalInt(value: unknown, min: number, max: number): value is number | null {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max)
  );
}

function isEquipmentItem(value: unknown): value is EquipmentItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.name === "string" &&
    item.name.trim().length >= 1 &&
    item.name.trim().length <= MAX_EQUIPMENT_NAME_LENGTH &&
    isOptionalInt(item.qty, 1, MAX_EQUIPMENT_QTY)
  );
}

function normalizeEquipmentItems(value: unknown): EquipmentItem[] {
  if (!Array.isArray(value)) return [];
  const items: EquipmentItem[] = [];
  for (const raw of value) {
    if (!isEquipmentItem(raw)) continue;
    items.push({
      name: raw.name.trim(),
      qty: raw.qty === undefined ? null : raw.qty,
    });
  }
  return items.slice(0, MAX_EQUIPMENT_ITEMS);
}

function isSaveInput(value: unknown): value is SaveSessionPlanInput {
  if (!value || typeof value !== "object") return false;
  const input = value as Record<string, unknown>;

  return (
    typeof input.trainingId === "string" &&
    UUID_PATTERN.test(input.trainingId) &&
    isOptionalText(input.goal, 500) &&
    isOptionalText(input.equipment, 500) &&
    isOptionalText(input.notes, 2000) &&
    (input.gameObjective === undefined || isOptionalText(input.gameObjective, 500)) &&
    (input.gamePrinciples === undefined || isOptionalText(input.gamePrinciples, 500)) &&
    (input.actions === undefined || isOptionalText(input.actions, 500)) &&
    isOptionalInt(input.sessionNumber, 1, 999) &&
    isOptionalInt(input.playerCount, 1, 60) &&
    (input.equipmentItems === undefined ||
      (Array.isArray(input.equipmentItems) &&
        input.equipmentItems.length <= MAX_EQUIPMENT_ITEMS &&
        input.equipmentItems.every(isEquipmentItem))) &&
    Array.isArray(input.blocks) &&
    input.blocks.length <= 30 &&
    input.blocks.every(isBlockInput)
  );
}

export async function getSessionPlanForTrainingAction(
  trainingId: TrainingId
): Promise<ActionResult<SessionPlanEditorData>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Zaloguj się, aby otworzyć konspekt." };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("club_id, role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.is_active === false || !isStaffRole(profile.role)) {
      return { success: false, error: "Brak aktywnego profilu pracownika." };
    }
    if (!profile.club_id || !UUID_PATTERN.test(trainingId)) {
      return { success: false, error: "Nie znaleziono jednostki lub brak dostępu." };
    }

    const { data: training, error: trainingError } = await supabase
      .from("trainings")
      .select(`
        id,
        club_id,
        team_id,
        lead_coach_id,
        date,
        start_time,
        end_time,
        topic,
        main_goal,
        planned_rpe,
        status,
        teams ( name, age_group )
      `)
      .eq("id", trainingId)
      .eq("club_id", profile.club_id)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training) {
      return { success: false, error: "Nie znaleziono jednostki lub brak dostępu." };
    }

    let canAccess = profile.role === "club_admin" || profile.role === "coordinator";
    if (profile.role === "coach" && training.lead_coach_id === user.id) canAccess = true;
    if (profile.role === "coach" && !canAccess) {
      const { data: assignment, error: assignmentError } = await supabase
        .from("team_coaches")
        .select("id")
        .eq("club_id", profile.club_id)
        .eq("team_id", training.team_id)
        .eq("coach_id", user.id)
        .is("revoked_at", null)
        .maybeSingle();

      if (assignmentError) throw assignmentError;
      canAccess = Boolean(assignment);
    }

    if (!canAccess) {
      return { success: false, error: "Brak uprawnień do jednostki treningowej." };
    }

    const [
      { data: plan, error: planError },
      { data: settingsRow, error: settingsError },
      { count: activePlayerCount, error: playersCountError },
      { data: reviewerRow, error: reviewerError },
    ] = await Promise.all([
      supabase
        .from("session_plans")
        .select(
          "id, goal, equipment, notes, game_objective, game_principles, actions, session_number, player_count, equipment_items, status"
        )
        .eq("training_id", trainingId)
        .eq("club_id", profile.club_id)
        .maybeSingle(),
      supabase
        .from("club_training_settings")
        .select("program_profile")
        .eq("club_id", profile.club_id)
        .maybeSingle(),
      supabase
        .from("players")
        .select("id", { count: "exact", head: true })
        .eq("club_id", profile.club_id)
        .eq("current_team_id", training.team_id)
        .eq("is_active", true),
      supabase
        .from("training_reviewers")
        .select("reviewer:profiles!training_reviewers_reviewer_id_fkey ( full_name )")
        .eq("club_id", profile.club_id)
        .eq("training_id", trainingId)
        .limit(1)
        .maybeSingle(),
    ]);

    if (planError) throw planError;
    if (settingsError) throw settingsError;
    if (playersCountError) throw playersCountError;
    if (reviewerError) throw reviewerError;

    const reviewerProfile = reviewerRow?.reviewer
      ? Array.isArray(reviewerRow.reviewer)
        ? reviewerRow.reviewer[0]
        : reviewerRow.reviewer
      : null;
    const programProfile = (settingsRow?.program_profile ?? "standard") as TrainingProgramProfile;

    const { data: blocks, error: blocksError } = plan
      ? await supabase
          .from("session_plan_blocks")
          .select("id, part, position, exercise_id, title, duration_min, description, organization, coaching_points, image_path, diagram")
          .eq("plan_id", plan.id)
          .eq("club_id", profile.club_id)
          .order("part")
          .order("position")
      : { data: [], error: null };

    if (blocksError) throw blocksError;
    const blockImageUrls = await getSignedImageUrls(
      (blocks ?? []).map((block) => block.image_path)
    );

    let summary: SessionPlanSummary | null = null;
    if (training.status === "completed") {
      const [evaluationsResult, surveysResult, outcomeResult] = await Promise.all([
        supabase
          .from("evaluations")
          .select("is_present, score")
          .eq("training_id", trainingId)
          .eq("club_id", profile.club_id),
        supabase
          .from("post_training_surveys")
          .select("fatigue")
          .eq("training_id", trainingId)
          .eq("club_id", profile.club_id)
          .eq("is_completed", true)
          .not("fatigue", "is", null),
        plan
          ? supabase
              .from("session_plan_outcomes")
              .select("goal_outcome")
              .eq("plan_id", plan.id)
              .eq("club_id", profile.club_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (evaluationsResult.error) throw evaluationsResult.error;
      if (surveysResult.error) throw surveysResult.error;
      if (outcomeResult.error) throw outcomeResult.error;

      const presentCount = (evaluationsResult.data ?? []).filter((item) => item.is_present).length;
      const evaluatedCount = (evaluationsResult.data ?? []).filter(
        (item) => item.is_present && item.score !== null
      ).length;
      const rpeValues = (surveysResult.data ?? [])
        .map((survey) => survey.fatigue)
        .filter((value): value is number => value !== null);
      summary = {
        evaluatedCount,
        presentCount,
        plannedRpe: training.planned_rpe,
        averageRpe:
          rpeValues.length > 0
            ? Number((rpeValues.reduce((total, value) => total + value, 0) / rpeValues.length).toFixed(1))
            : null,
        goalOutcome:
          outcomeResult.data?.goal_outcome === "yes" ||
          outcomeResult.data?.goal_outcome === "partly" ||
          outcomeResult.data?.goal_outcome === "no"
            ? outcomeResult.data.goal_outcome
            : null,
      };
    }

    const team = Array.isArray(training.teams) ? training.teams[0] : training.teams;

    return {
      success: true,
      data: {
        canEdit: profile.role === "coach" && training.lead_coach_id === user.id,
        programProfile,
        training: {
          id: training.id,
          date: training.date,
          startTime: training.start_time,
          endTime: training.end_time,
          teamName: team?.name ?? "Drużyna",
          ageGroup: team?.age_group ?? null,
          topic: training.topic,
          mainGoal: training.main_goal,
          activePlayerCount: activePlayerCount ?? null,
          assistantCoachName: reviewerProfile?.full_name ?? null,
        },
        plan: {
          id: plan?.id ?? null,
          goal: plan?.goal ?? training.main_goal,
          equipment: plan?.equipment ?? null,
          notes: plan?.notes ?? null,
          gameObjective: plan?.game_objective ?? null,
          gamePrinciples: plan?.game_principles ?? null,
          actions: plan?.actions ?? null,
          sessionNumber: plan?.session_number ?? null,
          playerCount: plan?.player_count ?? null,
          equipmentItems: normalizeEquipmentItems(plan?.equipment_items),
          status: plan?.status === "ready" ? "ready" : "draft",
          blocks: (blocks ?? []).map((block) => ({
            id: block.id,
            part: block.part as SessionPlanPart,
            position: block.position,
            exerciseId: block.exercise_id,
            title: block.title,
            durationMin: block.duration_min,
            description: block.description,
            organization: block.organization,
            coachingPoints: block.coaching_points,
            imagePath: block.image_path ?? null,
            imageUrl: block.image_path
              ? (blockImageUrls.get(block.image_path) ?? null)
              : null,
            diagram: parseStoredDrillDiagram(block.diagram),
          })),
        },
        summary,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się wczytać konspektu."),
    };
  }
}

export async function markSessionPlanReadyAction(
  trainingId: TrainingId
): Promise<ActionResult<SavedSessionPlan>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Zaloguj się, aby oznaczyć konspekt jako gotowy." };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("club_id, role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.is_active === false || !isStaffRole(profile.role)) {
      return { success: false, error: "Brak aktywnego profilu pracownika." };
    }
    if (profile.role !== "coach" || !profile.club_id) {
      return { success: false, error: "Konspekt może zatwierdzić tylko trener prowadzący." };
    }
    if (!UUID_PATTERN.test(trainingId)) {
      return { success: false, error: "Identyfikator jednostki jest nieprawidłowy." };
    }

    const { data: training, error: trainingError } = await supabase
      .from("trainings")
      .select("id, club_id, lead_coach_id, main_goal")
      .eq("id", trainingId)
      .eq("club_id", profile.club_id)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training || training.lead_coach_id !== user.id) {
      return { success: false, error: "Brak uprawnień do edycji konspektu tego treningu." };
    }

    const { data: plan, error: planError } = await supabase
      .from("session_plans")
      .select("id, goal, equipment, game_objective, actions, equipment_items, status, ready_at")
      .eq("training_id", trainingId)
      .eq("club_id", profile.club_id)
      .maybeSingle();

    if (planError) throw planError;

    const { data: settings, error: settingsError } = await supabase
      .from("club_training_settings")
      .select("program_profile")
      .eq("club_id", profile.club_id)
      .maybeSingle();

    if (settingsError) throw settingsError;

    const { data: blocks, error: blocksError } = plan
      ? await supabase
          .from("session_plan_blocks")
          .select("part, duration_min")
          .eq("plan_id", plan.id)
          .eq("club_id", profile.club_id)
      : { data: [], error: null };

    if (blocksError) throw blocksError;

    const missingFields = validatePlanForReady(
      {
        goal: plan?.goal ?? training.main_goal,
        equipment: plan?.equipment ?? null,
        gameObjective: plan?.game_objective ?? null,
        actions: plan?.actions ?? null,
        equipmentItems: normalizeEquipmentItems(plan?.equipment_items),
        blocks: (blocks ?? []).map((block) => ({
          part: block.part as SessionPlanPart,
          durationMin: block.duration_min,
        })),
      },
      (settings?.program_profile ?? "standard") as TrainingProgramProfile
    );

    if (missingFields.length > 0) {
      if (plan?.status === "ready") {
        const { error: demoteError } = await supabase
          .from("session_plans")
          .update({ status: "draft", ready_at: null })
          .eq("id", plan.id)
          .eq("club_id", profile.club_id);
        if (demoteError) throw demoteError;
      }

      return {
        success: false,
        error: "Uzupełnij wymagane pola, aby oznaczyć konspekt jako gotowy.",
        missingFields,
      };
    }

    if (!plan) {
      return {
        success: false,
        error: "Najpierw zapisz konspekt.",
        missingFields: ["co najmniej jeden blok"],
      };
    }

    const { data: updatedPlan, error: updateError } = await supabase
      .from("session_plans")
      .update({ status: "ready", ready_at: new Date().toISOString() })
      .eq("id", plan.id)
      .eq("training_id", trainingId)
      .eq("club_id", profile.club_id)
      .select("id, status, ready_at")
      .single();

    if (updateError) throw updateError;

    return {
      success: true,
      data: {
        id: updatedPlan.id,
        status: updatedPlan.status as SessionPlanStatus,
        readyAt: updatedPlan.ready_at,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się oznaczyć konspektu jako gotowy."),
    };
  }
}

export async function importSessionPlanAction(
  trainingId: TrainingId,
  draft: ImportSessionPlanDraft
): Promise<ActionResult<SavedSessionPlan & { exercisesAdded: number }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: "Zaloguj się, aby zaimportować konspekt." };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("club_id, role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.is_active === false || !isStaffRole(profile.role)) {
      return { success: false, error: "Brak aktywnego profilu pracownika." };
    }
    if (profile.role !== "coach" || !profile.club_id) {
      return { success: false, error: "Konspekt może zaimportować tylko trener prowadzący." };
    }
    if (!UUID_PATTERN.test(trainingId)) {
      return { success: false, error: "Identyfikator jednostki jest nieprawidłowy." };
    }

    const { data: training, error: trainingError } = await supabase
      .from("trainings")
      .select("id, club_id, lead_coach_id")
      .eq("id", trainingId)
      .eq("club_id", profile.club_id)
      .maybeSingle();
    if (trainingError) throw trainingError;
    if (!training || training.lead_coach_id !== user.id) {
      return { success: false, error: "Brak uprawnień do edycji konspektu tego treningu." };
    }

    const saveInput: SaveSessionPlanInput = {
      trainingId,
      goal: draft.goal,
      equipment: draft.equipment,
      notes: draft.notes,
      gameObjective: draft.gameObjective ?? null,
      gamePrinciples: draft.gamePrinciples ?? null,
      actions: draft.actions ?? null,
      sessionNumber: draft.sessionNumber ?? null,
      playerCount: draft.playerCount ?? null,
      equipmentItems: draft.equipmentItems ?? [],
      blocks: draft.blocks,
    };
    if (!isSaveInput(saveInput)) {
      return { success: false, error: "Dane importowanego konspektu są nieprawidłowe." };
    }

    const hasInvalidImagePath = saveInput.blocks.some(
      (block) =>
        block.imagePath !== undefined &&
        block.imagePath !== null &&
        !isValidImagePathForClub(block.imagePath, profile.club_id!)
    );
    if (hasInvalidImagePath) {
      return { success: false, error: "Ścieżka grafiki ćwiczenia jest nieprawidłowa." };
    }

    const validatedBlockDiagrams: Array<DrillDiagram | null> = [];
    for (const block of saveInput.blocks) {
      if (block.diagram === undefined || block.diagram === null) {
        validatedBlockDiagrams.push(null);
        continue;
      }
      const diagramCheck = validateDrillDiagram(block.diagram);
      if (!diagramCheck.ok) {
        return { success: false, error: diagramCheck.error };
      }
      validatedBlockDiagrams.push(diagramCheck.value);
    }

    const normalizedEquipmentItems = normalizeEquipmentItems(saveInput.equipmentItems);
    const { data: planId, error: saveError } = await supabase.rpc("save_session_plan", {
      p_plan: {
        training_id: trainingId,
        goal: saveInput.goal,
        equipment: saveInput.equipment,
        notes: saveInput.notes,
        game_objective: saveInput.gameObjective ?? null,
        game_principles: saveInput.gamePrinciples ?? null,
        actions: saveInput.actions ?? null,
        session_number: saveInput.sessionNumber ?? null,
        player_count: saveInput.playerCount ?? null,
        equipment_items: normalizedEquipmentItems,
      },
      p_blocks: saveInput.blocks.map((block, index) => ({
        part: block.part,
        position: Number.isInteger(block.position) ? block.position : index,
        exercise_id: block.exerciseId,
        title: block.title,
        duration_min: block.durationMin,
        description: block.description,
        organization: block.organization,
        coaching_points: block.coachingPoints,
        image_path: block.imagePath ?? null,
        diagram: validatedBlockDiagrams[index] ?? null,
      })),
    });
    if (saveError) throw saveError;
    if (typeof planId !== "string") {
      throw new Error("Import konspektu nie zwrócił identyfikatora.");
    }

    // Import zawsze zapisuje konspekt jako szkic.
    const { data: updatedPlan, error: updateError } = await supabase
      .from("session_plans")
      .update({ status: "draft", ready_at: null })
      .eq("id", planId)
      .eq("club_id", profile.club_id)
      .select("id, status, ready_at")
      .single();
    if (updateError) throw updateError;

    let exercisesAdded = 0;
    if (draft.saveExercisesToLibrary) {
      const exerciseRows = saveInput.blocks
        .map((block, index) => ({ block, diagram: validatedBlockDiagrams[index] ?? null }))
        .filter(({ block }) => block.title.trim().length >= 2)
        .map(({ block, diagram }) => ({
          club_id: profile.club_id!,
          title: block.title.trim().slice(0, 120),
          description: block.description ?? null,
          organization: block.organization ?? null,
          coaching_points: block.coachingPoints ?? null,
          default_duration_min: block.durationMin ?? null,
          visibility: "club" as const,
          image_path: block.imagePath ?? null,
          diagram,
        }));
      if (exerciseRows.length > 0) {
        const { data: inserted, error: insertError } = await supabase
          .from("exercises")
          .insert(exerciseRows)
          .select("id");
        if (insertError) throw insertError;
        exercisesAdded = inserted?.length ?? 0;
      }
    }

    return {
      success: true,
      data: {
        id: updatedPlan.id,
        status: updatedPlan.status as SessionPlanStatus,
        readyAt: updatedPlan.ready_at,
        exercisesAdded,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zaimportować konspektu."),
    };
  }
}

export async function saveSessionPlanAction(
  input: SaveSessionPlanInput
): Promise<ActionResult<SavedSessionPlan>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Zaloguj się, aby zapisać konspekt." };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("club_id, role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.is_active === false || !isStaffRole(profile.role)) {
      return { success: false, error: "Brak aktywnego profilu pracownika." };
    }
    if (profile.role !== "coach" || !profile.club_id) {
      return { success: false, error: "Konspekt treningu może zapisać tylko trener prowadzący." };
    }

    const { data: training, error: trainingError } = await supabase
      .from("trainings")
      .select("id, club_id, lead_coach_id")
      .eq("id", input.trainingId)
      .eq("club_id", profile.club_id)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training || training.lead_coach_id !== user.id) {
      return { success: false, error: "Brak uprawnień do edycji konspektu tego treningu." };
    }

    if (!isSaveInput(input)) {
      return { success: false, error: "Dane konspektu są nieprawidłowe." };
    }
    const hasInvalidImagePath = input.blocks.some(
      (block) =>
        block.imagePath !== undefined &&
        block.imagePath !== null &&
        !isValidImagePathForClub(block.imagePath, profile.club_id!)
    );
    if (hasInvalidImagePath) {
      return { success: false, error: "Ścieżka grafiki ćwiczenia jest nieprawidłowa." };
    }

    const validatedBlockDiagrams: Array<DrillDiagram | null> = [];
    for (const block of input.blocks) {
      if (block.diagram === undefined || block.diagram === null) {
        validatedBlockDiagrams.push(null);
        continue;
      }
      const diagramCheck = validateDrillDiagram(block.diagram);
      if (!diagramCheck.ok) {
        return { success: false, error: diagramCheck.error };
      }
      validatedBlockDiagrams.push(diagramCheck.value);
    }

    const normalizedEquipmentItems = normalizeEquipmentItems(input.equipmentItems);
    const { data: planId, error: saveError } = await supabase.rpc("save_session_plan", {
      p_plan: {
        training_id: input.trainingId,
        goal: input.goal,
        equipment: input.equipment,
        notes: input.notes,
        game_objective: input.gameObjective ?? null,
        game_principles: input.gamePrinciples ?? null,
        actions: input.actions ?? null,
        session_number: input.sessionNumber ?? null,
        player_count: input.playerCount ?? null,
        equipment_items: normalizedEquipmentItems,
      },
      p_blocks: input.blocks.map((block, index) => ({
        part: block.part,
        position: block.position,
        exercise_id: block.exerciseId,
        title: block.title,
        duration_min: block.durationMin,
        description: block.description,
        organization: block.organization,
        coaching_points: block.coachingPoints,
        image_path: block.imagePath ?? null,
        diagram: validatedBlockDiagrams[index] ?? null,
      })),
    });

    if (saveError) throw saveError;
    if (typeof planId !== "string") {
      throw new Error("Zapis konspektu nie zwrócił identyfikatora.");
    }

    const { data: plan, error: planError } = await supabase
      .from("session_plans")
      .select("id, goal, equipment, game_objective, actions, equipment_items, status, ready_at")
      .eq("id", planId)
      .eq("club_id", profile.club_id)
      .single();

    if (planError) throw planError;

    let status = plan.status as SessionPlanStatus;
    let readyAt = plan.ready_at;
    let missingFields: string[] | undefined;

    if (status === "ready") {
      const { data: settings, error: settingsError } = await supabase
        .from("club_training_settings")
        .select("program_profile")
        .eq("club_id", profile.club_id)
        .maybeSingle();

      if (settingsError) throw settingsError;

      const profileName = (settings?.program_profile ?? "standard") as TrainingProgramProfile;
      const { data: blocks, error: blocksError } = await supabase
        .from("session_plan_blocks")
        .select("part, duration_min")
        .eq("plan_id", planId)
        .eq("club_id", profile.club_id);

      if (blocksError) throw blocksError;

      missingFields = validatePlanForReady(
        {
          goal: plan.goal,
          equipment: plan.equipment,
          gameObjective: plan.game_objective,
          actions: plan.actions,
          equipmentItems: normalizeEquipmentItems(plan.equipment_items),
          blocks: (blocks ?? []).map((block) => ({
            part: block.part as SessionPlanPart,
            durationMin: block.duration_min,
          })),
        },
        profileName
      );

      if (missingFields.length > 0) {
        const { data: updatedPlan, error: updateError } = await supabase
          .from("session_plans")
          .update({ status: "draft", ready_at: null })
          .eq("id", planId)
          .eq("club_id", profile.club_id)
          .select("status, ready_at")
          .single();

        if (updateError) throw updateError;
        status = updatedPlan.status as SessionPlanStatus;
        readyAt = updatedPlan.ready_at;
      } else {
        missingFields = undefined;
      }
    }

    return {
      success: true,
      data: {
        id: planId,
        status,
        readyAt,
        ...(missingFields ? { missingFields } : {}),
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać konspektu."),
    };
  }
}

const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  programProfile: "standard",
  sessionPlansEnabled: true,
  cyclePlansEnabled: true,
  aiPlanBuilderEnabled: false,
  kidsSurveyTopicEnabled: false,
  minGameShareKids: 50,
  minFinalGameMinutes: 20,
};

function mapTrainingSettings(row: {
  program_profile: TrainingProgramProfile;
  session_plans_enabled: boolean;
  cycle_plans_enabled: boolean;
  ai_plan_builder_enabled: boolean;
  kids_survey_topic_enabled: boolean;
  min_game_share_kids: number;
  min_final_game_minutes: number;
}): TrainingSettings {
  return {
    programProfile: row.program_profile,
    sessionPlansEnabled: row.session_plans_enabled,
    cyclePlansEnabled: row.cycle_plans_enabled,
    aiPlanBuilderEnabled: row.ai_plan_builder_enabled,
    kidsSurveyTopicEnabled: row.kids_survey_topic_enabled,
    minGameShareKids: row.min_game_share_kids,
    minFinalGameMinutes: row.min_final_game_minutes,
  };
}

export async function getTrainingSettingsAction(): Promise<ActionResult<TrainingSettings>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId } = result.context;
    const { data, error } = await supabase
      .from("club_training_settings")
      .select(
        "program_profile, session_plans_enabled, cycle_plans_enabled, ai_plan_builder_enabled, kids_survey_topic_enabled, min_game_share_kids, min_final_game_minutes"
      )
      .eq("club_id", clubId)
      .maybeSingle();

    if (error) throw error;
    return {
      success: true,
      data: data ? mapTrainingSettings(data) : { ...DEFAULT_TRAINING_SETTINGS },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać ustawień szkolenia."),
    };
  }
}

export async function updateTrainingSettingsAction(
  input: UpdateTrainingSettingsInput
): Promise<ActionResult<TrainingSettings>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId, role } = result.context;
    if (role !== "club_admin") {
      return { success: false, error: "Ustawienia szkolenia może zmienić tylko administrator klubu." };
    }
    if (!isRecord(input)) {
      return { success: false, error: "Ustawienia szkolenia są nieprawidłowe." };
    }
    const allowedKeys = new Set([
      "programProfile",
      "sessionPlansEnabled",
      "cyclePlansEnabled",
      "aiPlanBuilderEnabled",
      "kidsSurveyTopicEnabled",
      "minGameShareKids",
      "minFinalGameMinutes",
    ]);
    if (Object.keys(input).some((key) => !allowedKeys.has(key)) || Object.keys(input).length === 0) {
      return { success: false, error: "Ustawienia szkolenia są nieprawidłowe." };
    }
    if (
      (input.programProfile !== undefined &&
        input.programProfile !== "standard" &&
        input.programProfile !== "pzpn") ||
      (
        [
          "sessionPlansEnabled",
          "cyclePlansEnabled",
          "aiPlanBuilderEnabled",
          "kidsSurveyTopicEnabled",
        ] as const
      ).some((key) => input[key] !== undefined && typeof input[key] !== "boolean") ||
      (input.minGameShareKids !== undefined &&
        (typeof input.minGameShareKids !== "number" ||
          !Number.isInteger(input.minGameShareKids) ||
          input.minGameShareKids < 0 ||
          input.minGameShareKids > 100)) ||
      (input.minFinalGameMinutes !== undefined &&
        (typeof input.minFinalGameMinutes !== "number" ||
          !Number.isInteger(input.minFinalGameMinutes) ||
          input.minFinalGameMinutes < 0 ||
          input.minFinalGameMinutes > 60))
    ) {
      return { success: false, error: "Ustawienia szkolenia są nieprawidłowe." };
    }

    const { data: current, error: currentError } = await supabase
      .from("club_training_settings")
      .select(
        "program_profile, session_plans_enabled, cycle_plans_enabled, ai_plan_builder_enabled, kids_survey_topic_enabled, min_game_share_kids, min_final_game_minutes"
      )
      .eq("club_id", clubId)
      .maybeSingle();
    if (currentError) throw currentError;

    const settings = { ...DEFAULT_TRAINING_SETTINGS, ...(current ? mapTrainingSettings(current) : {}), ...input };
    const { data, error } = await supabase
      .from("club_training_settings")
      .upsert(
        {
          club_id: clubId,
          program_profile: settings.programProfile,
          session_plans_enabled: settings.sessionPlansEnabled,
          cycle_plans_enabled: settings.cyclePlansEnabled,
          ai_plan_builder_enabled: settings.aiPlanBuilderEnabled,
          kids_survey_topic_enabled: settings.kidsSurveyTopicEnabled,
          min_game_share_kids: settings.minGameShareKids,
          min_final_game_minutes: settings.minFinalGameMinutes,
        },
        { onConflict: "club_id" }
      )
      .select(
        "program_profile, session_plans_enabled, cycle_plans_enabled, ai_plan_builder_enabled, kids_survey_topic_enabled, min_game_share_kids, min_final_game_minutes"
      )
      .single();

    if (error) throw error;
    return { success: true, data: mapTrainingSettings(data) };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać ustawień szkolenia."),
    };
  }
}

function isExerciseInput(value: unknown): value is SaveExerciseInput {
  if (!isRecord(value)) return false;
  const isTextOrNull = (field: unknown, limit: number) =>
    field === undefined || field === null || (typeof field === "string" && field.length <= limit);
  const isStringArray = (field: unknown) =>
    field === undefined ||
    (Array.isArray(field) &&
      field.length <= 30 &&
      field.every((item) => typeof item === "string" && item.length > 0 && item.length <= 80));

  return (
    (value.id === undefined || (typeof value.id === "string" && UUID_PATTERN.test(value.id))) &&
    typeof value.title === "string" &&
    value.title.trim().length >= 2 &&
    value.title.length <= 120 &&
    isTextOrNull(value.description, 2000) &&
    isTextOrNull(value.organization, 1000) &&
    isTextOrNull(value.coachingPoints, 1000) &&
    isTextOrNull(value.equipment, 300) &&
    (value.defaultDurationMin === undefined ||
      value.defaultDurationMin === null ||
      (typeof value.defaultDurationMin === "number" &&
        Number.isInteger(value.defaultDurationMin) &&
        value.defaultDurationMin >= 1 &&
        value.defaultDurationMin <= 120)) &&
    isStringArray(value.ageGroups) &&
    isStringArray(value.themes) &&
    (value.visibility === undefined || value.visibility === "club" || value.visibility === "private") &&
    isTextOrNull(value.imagePath, 300)
  );
}

function exercisePayload(input: SaveExerciseInput, validatedDiagram: DrillDiagram | null) {
  return {
    title: input.title.trim(),
    description: input.description ?? null,
    organization: input.organization ?? null,
    coaching_points: input.coachingPoints ?? null,
    equipment: input.equipment ?? null,
    default_duration_min: input.defaultDurationMin ?? null,
    age_groups: input.ageGroups ?? [],
    themes: input.themes ?? [],
    visibility: input.visibility ?? "club",
    image_path: input.imagePath ?? null,
    diagram: validatedDiagram,
  };
}

export async function listExercisesAction(
  filters: ExerciseFilters = {}
): Promise<ActionResult<Exercise[]>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    if (!isRecord(filters)) {
      return { success: false, error: "Filtry biblioteki ćwiczeń są nieprawidłowe." };
    }
    const searchValue = filters.search;
    const themeValue = filters.theme;
    const ageGroupValue = filters.ageGroup;
    if (
      (searchValue !== undefined && (typeof searchValue !== "string" || searchValue.length > 120)) ||
      (themeValue !== undefined && (typeof themeValue !== "string" || themeValue.length > 80)) ||
      (ageGroupValue !== undefined && (typeof ageGroupValue !== "string" || ageGroupValue.length > 40))
    ) {
      return { success: false, error: "Filtry biblioteki ćwiczeń są nieprawidłowe." };
    }
    const search = typeof searchValue === "string" ? searchValue.trim() : undefined;
    const theme = typeof themeValue === "string" ? themeValue.trim() : undefined;
    const ageGroup = typeof ageGroupValue === "string" ? ageGroupValue.trim() : undefined;

    let query = result.context.supabase
      .from("exercises")
      .select(
        "id, title, description, organization, coaching_points, equipment, default_duration_min, age_groups, themes, visibility, author_id, image_path, diagram"
      )
      .eq("club_id", result.context.clubId)
      .is("archived_at", null)
      .order("title");
    if (search) query = query.ilike("title", `%${search.replace(/[%_\\]/g, "\\$&")}%`);
    if (theme) query = query.contains("themes", [theme]);
    if (ageGroup) query = query.contains("age_groups", [ageGroup]);

    const { data, error } = await query;
    if (error) throw error;
    const rows = data ?? [];
    const signedUrls = await getSignedImageUrls(rows.map((row) => row.image_path));
    return { success: true, data: rows.map((row) => mapExercise(row, signedUrls)) };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać biblioteki ćwiczeń."),
    };
  }
}

export async function saveExerciseAction(
  input: SaveExerciseInput
): Promise<ActionResult<Exercise>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, userId, clubId, role } = result.context;
    if (!isExerciseInput(input)) {
      return { success: false, error: "Dane ćwiczenia są nieprawidłowe." };
    }
    if (
      input.imagePath !== undefined &&
      input.imagePath !== null &&
      !isValidImagePathForClub(input.imagePath, clubId)
    ) {
      return { success: false, error: "Ścieżka grafiki ćwiczenia jest nieprawidłowa." };
    }

    let validatedDiagram: DrillDiagram | null = null;
    if (input.diagram !== undefined && input.diagram !== null) {
      const diagramCheck = validateDrillDiagram(input.diagram);
      if (!diagramCheck.ok) {
        return { success: false, error: diagramCheck.error };
      }
      validatedDiagram = diagramCheck.value;
    }

    const payload = exercisePayload(input, validatedDiagram);
    if (input.id) {
      const { data: exercise, error: exerciseError } = await supabase
        .from("exercises")
        .select("id, author_id")
        .eq("id", input.id)
        .eq("club_id", clubId)
        .maybeSingle();
      if (exerciseError) throw exerciseError;
      if (!exercise) return { success: false, error: "Nie znaleziono ćwiczenia." };
      if (
        exercise.author_id !== userId &&
        role !== "coordinator" &&
        role !== "club_admin"
      ) {
        return { success: false, error: "Nie masz uprawnień do edycji tego ćwiczenia." };
      }

      const { data, error } = await supabase
        .from("exercises")
        .update(payload)
        .eq("id", input.id)
        .eq("club_id", clubId)
        .select(
          "id, title, description, organization, coaching_points, equipment, default_duration_min, age_groups, themes, visibility, author_id, image_path, diagram"
        )
        .single();
      if (error) throw error;
      const signedUrls = await getSignedImageUrls([data.image_path]);
      return { success: true, data: mapExercise(data, signedUrls) };
    }

    const { data, error } = await supabase
      .from("exercises")
      .insert({ ...payload, club_id: clubId })
      .select(
        "id, title, description, organization, coaching_points, equipment, default_duration_min, age_groups, themes, visibility, author_id, image_path, diagram"
      )
      .single();
    if (error) throw error;
    const signedUrls = await getSignedImageUrls([data.image_path]);
    return { success: true, data: mapExercise(data, signedUrls) };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać ćwiczenia."),
    };
  }
}

export async function archiveExerciseAction(
  id: ExerciseId
): Promise<ActionResult<ArchivedExercise>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, userId, clubId, role } = result.context;
    if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
      return { success: false, error: "Identyfikator ćwiczenia jest nieprawidłowy." };
    }

    const { data: exercise, error: exerciseError } = await supabase
      .from("exercises")
      .select("id, author_id")
      .eq("id", id)
      .eq("club_id", clubId)
      .maybeSingle();
    if (exerciseError) throw exerciseError;
    if (!exercise) return { success: false, error: "Nie znaleziono ćwiczenia." };
    if (
      exercise.author_id !== userId &&
      role !== "coordinator" &&
      role !== "club_admin"
    ) {
      return { success: false, error: "Nie masz uprawnień do archiwizacji tego ćwiczenia." };
    }

    const { error } = await supabase
      .from("exercises")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", id)
      .eq("club_id", clubId);
    if (error) throw error;
    return { success: true, data: { id } };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zarchiwizować ćwiczenia."),
    };
  }
}

export async function listTemplatesAction(): Promise<ActionResult<SessionPlanTemplate[]>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId } = result.context;
    const { data: templates, error: templatesError } = await supabase
      .from("session_plans")
      .select(
        "id, template_name, goal, equipment, notes, game_objective, game_principles, actions, session_number, player_count, equipment_items, created_at"
      )
      .eq("club_id", clubId)
      .is("training_id", null)
      .is("archived_at", null)
      .order("template_name");
    if (templatesError) throw templatesError;

    const templateIds = (templates ?? []).map((template) => template.id);
    const blockCounts = new Map<string, number>();
    if (templateIds.length > 0) {
      const { data: blocks, error: blocksError } = await supabase
        .from("session_plan_blocks")
        .select("plan_id")
        .eq("club_id", clubId)
        .in("plan_id", templateIds);
      if (blocksError) throw blocksError;
      for (const block of blocks ?? []) {
        blockCounts.set(block.plan_id, (blockCounts.get(block.plan_id) ?? 0) + 1);
      }
    }

    return {
      success: true,
      data: (templates ?? []).map((template) => ({
        id: template.id,
        name: template.template_name ?? "",
        goal: template.goal,
        equipment: template.equipment,
        notes: template.notes,
        gameObjective: template.game_objective ?? null,
        gamePrinciples: template.game_principles ?? null,
        actions: template.actions ?? null,
        sessionNumber: template.session_number ?? null,
        playerCount: template.player_count ?? null,
        equipmentItems: normalizeEquipmentItems(template.equipment_items),
        createdAt: template.created_at,
        blockCount: blockCounts.get(template.id) ?? 0,
      })),
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać szablonów."),
    };
  }
}

async function canAccessTrainingForPlan(
  context: SessionPlanContext,
  training: { team_id: string; lead_coach_id: string | null }
): Promise<boolean> {
  if (context.role === "club_admin" || context.role === "coordinator") return true;
  if (context.role !== "coach") return false;
  if (training.lead_coach_id === context.userId) return true;

  const { data: assignment, error } = await context.supabase
    .from("team_coaches")
    .select("id")
    .eq("club_id", context.clubId)
    .eq("team_id", training.team_id)
    .eq("coach_id", context.userId)
    .is("revoked_at", null)
    .maybeSingle();
  if (error) throw error;
  return Boolean(assignment);
}

export async function saveAsTemplateAction(
  planId: SessionPlanId,
  name: string
): Promise<ActionResult<SavedSessionPlanTemplate>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId } = result.context;
    if (
      typeof planId !== "string" ||
      !UUID_PATTERN.test(planId) ||
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 120
    ) {
      return { success: false, error: "Dane szablonu są nieprawidłowe." };
    }

    const { data: plan, error: planError } = await supabase
      .from("session_plans")
      .select(
        "id, training_id, goal, equipment, notes, game_objective, game_principles, actions, session_number, player_count, equipment_items"
      )
      .eq("id", planId)
      .eq("club_id", clubId)
      .maybeSingle();
    if (planError) throw planError;
    if (!plan?.training_id) {
      return { success: false, error: "Nie znaleziono konspektu treningu." };
    }

    const { data: training, error: trainingError } = await supabase
      .from("trainings")
      .select("team_id, lead_coach_id")
      .eq("id", plan.training_id)
      .eq("club_id", clubId)
      .maybeSingle();
    if (trainingError) throw trainingError;
    if (!training || !(await canAccessTrainingForPlan(result.context, training))) {
      return { success: false, error: "Brak dostępu do konspektu tego treningu." };
    }

    const { data: blocks, error: blocksError } = await supabase
      .from("session_plan_blocks")
      .select("part, position, exercise_id, title, duration_min, description, organization, coaching_points, image_path, diagram")
      .eq("plan_id", planId)
      .eq("club_id", clubId)
      .order("part")
      .order("position");
    if (blocksError) throw blocksError;

    const { data: templateId, error: saveError } = await supabase.rpc(
      "save_session_plan_template",
      {
        p_plan: {
          template_name: name.trim(),
          goal: plan.goal,
          equipment: plan.equipment,
          notes: plan.notes,
          game_objective: plan.game_objective ?? null,
          game_principles: plan.game_principles ?? null,
          actions: plan.actions ?? null,
          session_number: plan.session_number ?? null,
          player_count: plan.player_count ?? null,
          equipment_items: normalizeEquipmentItems(plan.equipment_items),
        },
        p_blocks: (blocks ?? []).map((block) => ({
          part: block.part,
          position: block.position,
          exercise_id: block.exercise_id,
          title: block.title,
          duration_min: block.duration_min,
          description: block.description,
          organization: block.organization,
          coaching_points: block.coaching_points,
          image_path: block.image_path ?? null,
          diagram: block.diagram ?? null,
        })),
      }
    );
    if (saveError) throw saveError;
    if (typeof templateId !== "string") throw new Error("Zapis szablonu nie zwrócił identyfikatora.");
    return { success: true, data: { id: templateId, name: name.trim() } };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać szablonu."),
    };
  }
}

export async function renameTemplateAction(
  templateId: SessionPlanTemplateId,
  name: string
): Promise<ActionResult<SavedSessionPlanTemplate>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId, role } = result.context;
    if (role !== "coordinator" && role !== "club_admin") {
      return { success: false, error: "Brak uprawnień do zmiany nazwy szablonu." };
    }

    const trimmedName = typeof name === "string" ? name.trim() : "";
    if (
      typeof templateId !== "string" ||
      !UUID_PATTERN.test(templateId) ||
      trimmedName.length < 2 ||
      trimmedName.length > 120
    ) {
      return { success: false, error: "Dane szablonu są nieprawidłowe." };
    }

    const { data: template, error: templateError } = await supabase
      .from("session_plans")
      .select("id")
      .eq("id", templateId)
      .eq("club_id", clubId)
      .is("training_id", null)
      .is("archived_at", null)
      .maybeSingle();
    if (templateError) throw templateError;
    if (!template) return { success: false, error: "Nie znaleziono szablonu." };

    const { data, error } = await supabase
      .from("session_plans")
      .update({ template_name: trimmedName })
      .eq("id", templateId)
      .eq("club_id", clubId)
      .is("training_id", null)
      .is("archived_at", null)
      .select("id, template_name")
      .single();
    if (error) throw error;

    return {
      success: true,
      data: {
        id: data.id,
        name: data.template_name ?? trimmedName,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zmienić nazwy szablonu."),
    };
  }
}

export async function archiveTemplateAction(
  templateId: SessionPlanTemplateId
): Promise<ActionResult<{ id: SessionPlanTemplateId }>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId, role } = result.context;
    if (role !== "coordinator" && role !== "club_admin") {
      return { success: false, error: "Brak uprawnień do archiwizacji szablonu." };
    }

    if (typeof templateId !== "string" || !UUID_PATTERN.test(templateId)) {
      return { success: false, error: "Identyfikator szablonu jest nieprawidłowy." };
    }

    const { data: template, error: templateError } = await supabase
      .from("session_plans")
      .select("id")
      .eq("id", templateId)
      .eq("club_id", clubId)
      .is("training_id", null)
      .is("archived_at", null)
      .maybeSingle();
    if (templateError) throw templateError;
    if (!template) return { success: false, error: "Nie znaleziono szablonu." };

    const { data, error } = await supabase
      .from("session_plans")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", templateId)
      .eq("club_id", clubId)
      .is("training_id", null)
      .is("archived_at", null)
      .select("id")
      .single();
    if (error) throw error;

    return { success: true, data: { id: data.id } };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zarchiwizować szablonu."),
    };
  }
}

export async function applyTemplateAction(
  trainingId: TrainingId,
  templateId: SessionPlanTemplateId
): Promise<ActionResult<SavedSessionPlan>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId, role, userId } = result.context;
    if (
      typeof trainingId !== "string" ||
      !UUID_PATTERN.test(trainingId) ||
      typeof templateId !== "string" ||
      !UUID_PATTERN.test(templateId)
    ) {
      return { success: false, error: "Identyfikator treningu lub szablonu jest nieprawidłowy." };
    }
    if (role !== "coach") {
      return { success: false, error: "Szablon może zastosować tylko trener prowadzący." };
    }

    const { data: training, error: trainingError } = await supabase
      .from("trainings")
      .select("id, team_id, lead_coach_id")
      .eq("id", trainingId)
      .eq("club_id", clubId)
      .maybeSingle();
    if (trainingError) throw trainingError;
    if (!training || training.lead_coach_id !== userId) {
      return { success: false, error: "Brak uprawnień do edycji konspektu tego treningu." };
    }

    const { data: template, error: templateError } = await supabase
      .from("session_plans")
      .select(
        "id, template_name, goal, equipment, notes, game_objective, game_principles, actions, session_number, player_count, equipment_items"
      )
      .eq("id", templateId)
      .eq("club_id", clubId)
      .is("training_id", null)
      .is("archived_at", null)
      .maybeSingle();
    if (templateError) throw templateError;
    if (!template) return { success: false, error: "Nie znaleziono szablonu." };

    const { data: blocks, error: blocksError } = await supabase
      .from("session_plan_blocks")
      .select("part, position, exercise_id, title, duration_min, description, organization, coaching_points, image_path, diagram")
      .eq("plan_id", templateId)
      .eq("club_id", clubId)
      .order("part")
      .order("position");
    if (blocksError) throw blocksError;

    const { data: planId, error: saveError } = await supabase.rpc("save_session_plan", {
      p_plan: {
        training_id: trainingId,
        goal: template.goal,
        equipment: template.equipment,
        notes: template.notes,
        game_objective: template.game_objective ?? null,
        game_principles: template.game_principles ?? null,
        actions: template.actions ?? null,
        session_number: template.session_number ?? null,
        player_count: template.player_count ?? null,
        equipment_items: normalizeEquipmentItems(template.equipment_items),
      },
      p_blocks: (blocks ?? []).map((block) => ({
        part: block.part,
        position: block.position,
        exercise_id: block.exercise_id,
        title: block.title,
        duration_min: block.duration_min,
        description: block.description,
        organization: block.organization,
        coaching_points: block.coaching_points,
        image_path: block.image_path ?? null,
        diagram: block.diagram ?? null,
      })),
    });
    if (saveError) throw saveError;
    if (typeof planId !== "string") throw new Error("Zastosowanie szablonu nie zwróciło identyfikatora.");

    const { data: savedPlan, error: savedPlanError } = await supabase
      .from("session_plans")
      .select("id, status, ready_at")
      .eq("id", planId)
      .eq("club_id", clubId)
      .single();
    if (savedPlanError) throw savedPlanError;
    return {
      success: true,
      data: {
        id: savedPlan.id,
        status: savedPlan.status as SessionPlanStatus,
        readyAt: savedPlan.ready_at,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zastosować szablonu."),
    };
  }
}

export async function getSessionPlanOutcomeAction(
  planId: SessionPlanId
): Promise<ActionResult<SessionPlanOutcomeRecord>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId } = result.context;
    if (typeof planId !== "string" || !UUID_PATTERN.test(planId)) {
      return { success: false, error: "Identyfikator konspektu jest nieprawidłowy." };
    }

    const { data: plan, error: planError } = await supabase
      .from("session_plans")
      .select("id")
      .eq("id", planId)
      .eq("club_id", clubId)
      .not("training_id", "is", null)
      .maybeSingle();
    if (planError) throw planError;
    if (!plan) return { success: false, error: "Nie znaleziono konspektu treningu." };

    const { data, error } = await supabase
      .from("session_plan_outcomes")
      .select("plan_id, goal_outcome, note")
      .eq("plan_id", planId)
      .eq("club_id", clubId)
      .maybeSingle();
    if (error) throw error;

    const outcome =
      data?.goal_outcome === "yes" ||
      data?.goal_outcome === "partly" ||
      data?.goal_outcome === "no"
        ? data.goal_outcome
        : null;

    return {
      success: true,
      data: {
        planId,
        outcome,
        note: data?.note ?? null,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać wyniku celu konspektu."),
    };
  }
}

export async function saveSessionPlanOutcomeAction(
  planId: SessionPlanId,
  outcome: SessionPlanOutcome,
  note?: string
): Promise<ActionResult<SavedSessionPlanOutcome>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, userId, clubId, role } = result.context;
    if (
      typeof planId !== "string" ||
      !UUID_PATTERN.test(planId) ||
      (outcome !== "yes" && outcome !== "partly" && outcome !== "no") ||
      (note !== undefined && (typeof note !== "string" || note.length > 500))
    ) {
      return { success: false, error: "Wynik celu lub notatka są nieprawidłowe." };
    }
    if (role !== "coach") {
      return { success: false, error: "Wynik celu może zapisać tylko trener prowadzący." };
    }

    const { data: plan, error: planError } = await supabase
      .from("session_plans")
      .select("training_id")
      .eq("id", planId)
      .eq("club_id", clubId)
      .maybeSingle();
    if (planError) throw planError;
    if (!plan?.training_id) return { success: false, error: "Nie znaleziono konspektu treningu." };

    const { data: training, error: trainingError } = await supabase
      .from("trainings")
      .select("lead_coach_id")
      .eq("id", plan.training_id)
      .eq("club_id", clubId)
      .maybeSingle();
    if (trainingError) throw trainingError;
    if (!training || training.lead_coach_id !== userId) {
      return { success: false, error: "Brak uprawnień do zapisu wyniku tego konspektu." };
    }

    const { error } = await supabase.from("session_plan_outcomes").upsert(
      {
        plan_id: planId,
        club_id: clubId,
        coach_id: userId,
        goal_outcome: outcome,
        note: note?.trim() || null,
      },
      { onConflict: "plan_id" }
    );
    if (error) throw error;
    return { success: true, data: { planId } };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać wyniku celu."),
    };
  }
}

export async function getDocumentationReadinessAction(
  range: DocumentationReadinessRange
): Promise<ActionResult<DocumentationReadiness>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId, role } = result.context;
    if (role !== "coordinator" && role !== "club_admin") {
      return { success: false, error: "Brak uprawnień do podglądu gotowości dokumentacji." };
    }
    if (!isRecord(range) || !isValidDate(range.from) || !isValidDate(range.to) || range.from > range.to) {
      return { success: false, error: "Zakres dat jest nieprawidłowy." };
    }

    const { data: settings, error: settingsError } = await supabase
      .from("club_training_settings")
      .select("program_profile")
      .eq("club_id", clubId)
      .maybeSingle();
    if (settingsError) throw settingsError;
    if (settings?.program_profile !== "pzpn") {
      return { success: false, error: "Panel gotowości dokumentacji jest dostępny tylko dla profilu PZPN." };
    }

    const now = new Date();
    const today = getWarsawDateString(now);
    const firstAllowedDay = new Date(`${today}T00:00:00.000Z`);
    firstAllowedDay.setUTCDate(firstAllowedDay.getUTCDate() - 13);
    if (
      range.to > today ||
      range.from < firstAllowedDay.toISOString().slice(0, 10)
    ) {
      return { success: false, error: "Zakres gotowości obejmuje maksymalnie ostatnie 14 dni." };
    }

    const { data: trainings, error: trainingsError } = await supabase
      .from("trainings")
      .select("id, date, start_time, end_time, status, lead_coach_id, teams(name)")
      .eq("club_id", clubId)
      .neq("status", "cancelled")
      .gte("date", range.from)
      .lte("date", range.to)
      .order("date", { ascending: false });
    if (trainingsError) throw trainingsError;

    const trainingIds = (trainings ?? []).map((training) => training.id);
    const [plansResult, coachesResult] = await Promise.all([
      trainingIds.length > 0
        ? supabase
            .from("session_plans")
            .select("training_id, status")
            .eq("club_id", clubId)
            .in("training_id", trainingIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("club_id", clubId),
    ]);
    if (plansResult.error) throw plansResult.error;
    if (coachesResult.error) throw coachesResult.error;

    const statusByTraining = new Map(
      (plansResult.data ?? []).map((plan) => [plan.training_id, plan.status])
    );
    const coachNameById = new Map(
      (coachesResult.data ?? []).map((coach) => [coach.id, coach.full_name])
    );
    const items = (trainings ?? [])
      .filter((training) => (
        training.status !== "cancelled"
        && hasTrainingEndedInWarsaw(
          training.date,
          training.start_time,
          training.end_time,
          now,
        )
      ))
      .map((training) => {
        const status = statusByTraining.get(training.id);
        if (status === "ready") return null;
        const team = Array.isArray(training.teams) ? training.teams[0] : training.teams;
        return {
          trainingId: training.id,
          date: training.date,
          teamName: team?.name ?? "Drużyna",
          coachName: training.lead_coach_id
            ? coachNameById.get(training.lead_coach_id) ?? null
            : null,
          status: status === "draft" ? "szkic" as const : "brak" as const,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      success: true,
      data: { from: range.from, to: range.to, total: items.length, items },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać gotowości dokumentacji."),
    };
  }
}

export async function listCoachSessionPlansAction(): Promise<
  ActionResult<CoachSessionPlanListItem[]>
> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    const { supabase, clubId, userId, role } = result.context;

    const { data: settings, error: settingsError } = await supabase
      .from("club_training_settings")
      .select("session_plans_enabled")
      .eq("club_id", clubId)
      .maybeSingle();
    if (settingsError) throw settingsError;
    if (settings?.session_plans_enabled === false) {
      return { success: false, error: "Moduł konspektów treningów jest wyłączony." };
    }

    const { data: plans, error: plansError } = await supabase
      .from("session_plans")
      .select("id, training_id, goal, status, updated_at")
      .eq("club_id", clubId)
      .not("training_id", "is", null)
      .is("archived_at", null);
    if (plansError) throw plansError;

    const trainingIds = (plans ?? [])
      .map((plan) => plan.training_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (trainingIds.length === 0) {
      return { success: true, data: [] };
    }

    const [trainingsResult, assignmentsResult] = await Promise.all([
      supabase
        .from("trainings")
        .select(
          "id, team_id, lead_coach_id, date, start_time, end_time, status, topic, main_goal, teams(name, age_group)"
        )
        .eq("club_id", clubId)
        .in("id", [...new Set(trainingIds)]),
      role === "coach"
        ? supabase
            .from("team_coaches")
            .select("team_id")
            .eq("club_id", clubId)
            .eq("coach_id", userId)
            .is("revoked_at", null)
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (trainingsResult.error) throw trainingsResult.error;
    if (assignmentsResult.error) throw assignmentsResult.error;

    const assignedTeamIds = new Set(
      (assignmentsResult.data ?? []).map((row) => row.team_id)
    );
    const trainingsById = new Map(
      (trainingsResult.data ?? []).map((training) => [training.id, training])
    );

    const visiblePlans = (plans ?? []).filter((plan) => {
      if (!plan.training_id) return false;
      const training = trainingsById.get(plan.training_id);
      if (!training) return false;
      if (role === "club_admin" || role === "coordinator") return true;
      if (role !== "coach") return false;
      return training.lead_coach_id === userId || assignedTeamIds.has(training.team_id);
    });

    const visiblePlanIds = visiblePlans.map((plan) => plan.id);
    const blockCounts = new Map<string, number>();
    if (visiblePlanIds.length > 0) {
      const { data: blocks, error: blocksError } = await supabase
        .from("session_plan_blocks")
        .select("plan_id")
        .eq("club_id", clubId)
        .in("plan_id", visiblePlanIds);
      if (blocksError) throw blocksError;
      for (const block of blocks ?? []) {
        blockCounts.set(block.plan_id, (blockCounts.get(block.plan_id) ?? 0) + 1);
      }
    }

    const items: CoachSessionPlanListItem[] = [];
    for (const plan of visiblePlans) {
      if (!plan.training_id) continue;
      const training = trainingsById.get(plan.training_id);
      if (!training) continue;
      const team = Array.isArray(training.teams) ? training.teams[0] : training.teams;
      items.push({
        planId: plan.id,
        trainingId: training.id,
        trainingDate: training.date,
        startTime: training.start_time,
        endTime: training.end_time,
        trainingStatus: training.status,
        teamId: training.team_id,
        teamName: team?.name ?? "Drużyna",
        ageGroup: team?.age_group ?? null,
        topic: training.topic,
        goal: plan.goal ?? training.main_goal,
        status: plan.status as SessionPlanStatus,
        blockCount: blockCounts.get(plan.id) ?? 0,
        updatedAt: plan.updated_at,
      });
    }

    items.sort((a, b) => {
      const dateCompare = b.trainingDate.localeCompare(a.trainingDate);
      if (dateCompare !== 0) return dateCompare;
      return (b.startTime ?? "").localeCompare(a.startTime ?? "");
    });

    return { success: true, data: items };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać listy konspektów."),
    };
  }
}

export async function getSessionPlanStatusesAction(
  trainingIds: TrainingId[]
): Promise<ActionResult<TrainingSessionPlanStatuses>> {
  try {
    const result = await getSessionPlanContext();
    if (!result.success) return result;
    if (
      !Array.isArray(trainingIds) ||
      trainingIds.length > 1000 ||
      trainingIds.some((id) => typeof id !== "string" || !UUID_PATTERN.test(id))
    ) {
      return { success: false, error: "Lista identyfikatorów treningów jest nieprawidłowa." };
    }

    const statuses: TrainingSessionPlanStatuses = {};
    for (const trainingId of trainingIds) statuses[trainingId] = "none";
    if (trainingIds.length === 0) return { success: true, data: statuses };

    const { data, error } = await result.context.supabase
      .from("session_plans")
      .select("training_id, status")
      .eq("club_id", result.context.clubId)
      .in("training_id", [...new Set(trainingIds)]);
    if (error) throw error;
    for (const plan of data ?? []) {
      if (plan.training_id) statuses[plan.training_id] = plan.status as SessionPlanStatus;
    }
    return { success: true, data: statuses };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać statusów konspektów."),
    };
  }
}

export async function importSessionPlanWithAiAction(
  input: ImportSessionPlanWithAiInput
): Promise<ActionResult<AiImportedSessionPlan>> {
  try {
    const contextResult = await getSessionPlanContext();
    if (!contextResult.success) return contextResult;
    const { supabase, userId, clubId } = contextResult.context;

    const { data: consentProfile, error: consentError } = await supabase
      .from("profiles")
      .select("ai_consent_decision, ai_consent_version, ai_consent_at")
      .eq("id", userId)
      .eq("club_id", clubId)
      .maybeSingle();
    if (consentError) throw consentError;

    const aiResult = await runSessionPlanAiImport({
      consentProfile,
      input,
      consentRequired: AI_CONSENT_REQUIRED,
      requestJson: (options) => requestAiJson({
        ...options,
        source: "importSessionPlanWithAiAction",
      }),
    });
    if (!aiResult.success) return aiResult;
    return { success: true, data: aiResult.data };
  } catch (error: unknown) {
    await recordAppEvent({
      kind: "server_error",
      source: "importSessionPlanWithAiAction",
      message: "Nie udało się zaimportować konspektu z AI.",
    });
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się uporządkować konspektu z AI."),
    };
  }
}
