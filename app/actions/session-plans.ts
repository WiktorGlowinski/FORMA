"use server";

import { createClient } from "@/lib/supabase-server";
import { getErrorMessage } from "@/lib/error-message";
import { isStaffRole } from "@/lib/access";
import { validatePlanForReady } from "@/lib/training-program";
import {
  SESSION_PLAN_PARTS,
  type ActionResult,
  type SavedSessionPlan,
  type SaveSessionPlanInput,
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
