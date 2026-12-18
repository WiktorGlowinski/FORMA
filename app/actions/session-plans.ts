"use server";

import { createClient } from "@/lib/supabase-server";
import { getErrorMessage } from "@/lib/error-message";
import { isStaffRole } from "@/lib/access";
import { canAccessTraining } from "@/lib/training-access";
import { validatePlanForReady } from "@/lib/training-program";
import {
  SESSION_PLAN_PARTS,
  type ActionResult,
  type SavedSessionPlan,
  type SaveSessionPlanInput,
  type SessionPlanEditorData,
  type SessionPlanBlockInput,
  type SessionPlanPart,
  type SessionPlanStatus,
  type TrainingProgramProfile,
} from "@/lib/session-plan-types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function isSaveInput(value: unknown): value is SaveSessionPlanInput {
  if (!value || typeof value !== "object") return false;
  const input = value as Record<string, unknown>;

  return (
    typeof input.trainingId === "string" &&
    UUID_PATTERN.test(input.trainingId) &&
    isOptionalText(input.goal, 500) &&
    isOptionalText(input.equipment, 500) &&
    isOptionalText(input.notes, 2000) &&
    Array.isArray(input.blocks) &&
    input.blocks.length <= 30 &&
    input.blocks.every(isBlockInput)
  );
}

export async function getSessionPlanForTrainingAction(
  trainingId: string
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
        teams ( name, age_group )
      `)
      .eq("id", trainingId)
      .eq("club_id", profile.club_id)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training) {
      return { success: false, error: "Nie znaleziono jednostki lub brak dostępu." };
    }

    if (
      !(await canAccessTraining(user.id, {
        club_id: training.club_id,
        team_id: training.team_id,
        lead_coach_id: training.lead_coach_id,
      }))
    ) {
      return { success: false, error: "Brak uprawnień do jednostki treningowej." };
    }

    const { data: plan, error: planError } = await supabase
      .from("session_plans")
      .select("id, goal, equipment, notes, status")
      .eq("training_id", trainingId)
      .eq("club_id", profile.club_id)
      .maybeSingle();

    if (planError) throw planError;

    const { data: blocks, error: blocksError } = plan
      ? await supabase
          .from("session_plan_blocks")
          .select("id, part, position, exercise_id, title, duration_min, description, organization, coaching_points")
          .eq("plan_id", plan.id)
          .eq("club_id", profile.club_id)
          .order("part")
          .order("position")
      : { data: [], error: null };

    if (blocksError) throw blocksError;

    const team = Array.isArray(training.teams) ? training.teams[0] : training.teams;

    return {
      success: true,
      data: {
        canEdit: profile.role === "coach" && training.lead_coach_id === user.id,
        training: {
          id: training.id,
          date: training.date,
          startTime: training.start_time,
          endTime: training.end_time,
          teamName: team?.name ?? "Drużyna",
          ageGroup: team?.age_group ?? null,
          topic: training.topic,
          mainGoal: training.main_goal,
        },
        plan: {
          goal: plan?.goal ?? training.main_goal,
          equipment: plan?.equipment ?? null,
          notes: plan?.notes ?? null,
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
          })),
        },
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
  trainingId: string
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
      .select("id, goal, equipment, status, ready_at")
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

    const { data: planId, error: saveError } = await supabase.rpc("save_session_plan", {
      p_plan: {
        training_id: input.trainingId,
        goal: input.goal,
        equipment: input.equipment,
        notes: input.notes,
      },
      p_blocks: input.blocks.map((block) => ({
        part: block.part,
        position: block.position,
        exercise_id: block.exerciseId,
        title: block.title,
        duration_min: block.durationMin,
        description: block.description,
        organization: block.organization,
        coaching_points: block.coachingPoints,
      })),
    });

    if (saveError) throw saveError;
    if (typeof planId !== "string") {
      throw new Error("Zapis konspektu nie zwrócił identyfikatora.");
    }

    const { data: plan, error: planError } = await supabase
      .from("session_plans")
      .select("id, goal, equipment, status, ready_at")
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
