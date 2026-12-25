"use server";

import { createClient } from "@/lib/supabase-server";
import { getErrorMessage } from "@/lib/error-message";
import { isStaffRole } from "@/lib/access";
import {
  getSessionPlanForTrainingAction,
  getTrainingSettingsAction,
} from "@/app/actions/session-plans";
import type {
  ActionResult,
  SessionPlanEditorData,
  TrainingProgramProfile,
} from "@/lib/session-plan-types";

export interface SessionPlanPrintData {
  club: { name: string; logoUrl: string | null };
  coachName: string | null;
  assistantCoachName: string | null;
  place: string | null;
  programProfile: TrainingProgramProfile;
  training: SessionPlanEditorData["training"];
  plan: SessionPlanEditorData["plan"];
}

type Relation<T> = T | T[] | null;

function firstOf<T>(relation: Relation<T>): T | null {
  return Array.isArray(relation) ? (relation[0] ?? null) : relation;
}

/**
 * Dane do strony druku konspektu. Dostęp do treningu i treść konspektu sprawdza
 * getSessionPlanForTrainingAction; tu dochodzą tylko dane nagłówka dokumentu.
 */
export async function getSessionPlanPrintDataAction(
  trainingId: string
): Promise<ActionResult<SessionPlanPrintData>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: "Zaloguj się, aby wydrukować konspekt." };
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

    const [planResult, settingsResult] = await Promise.all([
      getSessionPlanForTrainingAction(trainingId),
      getTrainingSettingsAction(),
    ]);
    if (!planResult.success) return planResult;
    if (!settingsResult.success) return settingsResult;
    if (!settingsResult.data.sessionPlansEnabled) {
      return { success: false, error: "Konspekty treningów są wyłączone w ustawieniach klubu." };
    }

    const clubId = profile.club_id;
    const [trainingResult, clubResult] = await Promise.all([
      supabase
        .from("trainings")
        .select("location, lead_coach:profiles!trainings_lead_coach_id_fkey ( full_name )")
        .eq("id", trainingId)
        .eq("club_id", clubId)
        .maybeSingle(),
      supabase.from("clubs").select("name, logo_url").eq("id", clubId).maybeSingle(),
    ]);
    if (trainingResult.error) throw trainingResult.error;
    if (clubResult.error) throw clubResult.error;

    const leadCoach = firstOf<{ full_name: string | null }>(
      trainingResult.data?.lead_coach ?? null
    );

    return {
      success: true,
      data: {
        club: {
          name: clubResult.data?.name ?? "Klub",
          logoUrl: clubResult.data?.logo_url ?? null,
        },
        coachName: leadCoach?.full_name ?? null,
        assistantCoachName: planResult.data.training.assistantCoachName ?? null,
        place: trainingResult.data?.location ?? null,
        programProfile: settingsResult.data.programProfile,
        training: planResult.data.training,
        plan: planResult.data.plan,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się przygotować konspektu do druku."),
    };
  }
}
