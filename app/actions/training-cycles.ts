"use server";

import { createClient } from "@/lib/supabase-server";
import { getErrorMessage } from "@/lib/error-message";
import { isStaffRole } from "@/lib/access";
import type {
  ActionResult,
  SaveTrainingCycleInput,
  SaveTrainingCycleWeekInput,
  TrainingCycle,
  TrainingCycleId,
  TrainingCycleWeek,
  TrainingCycleWeekId,
  TrainingCycleWithWeeks,
} from "@/lib/session-plan-types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface TrainingCycleContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  clubId: string;
  role: string;
}

type TrainingCycleContextResult =
  | { success: true; context: TrainingCycleContext }
  | { success: false; error: string };

async function getTrainingCycleContext(): Promise<TrainingCycleContextResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { success: false, error: "Zaloguj się, aby zarządzać planem cyklu." };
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
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMonday(value: string): boolean {
  return new Date(`${value}T00:00:00.000Z`).getUTCDay() === 1;
}

function mapCycle(row: {
  id: string;
  team_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  goals: string | null;
}): TrainingCycle {
  return {
    id: row.id,
    teamId: row.team_id,
    name: row.name,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    goals: row.goals,
  };
}

function mapCycleWeek(row: {
  id: string;
  cycle_id: string;
  week_start: string;
  theme: string;
}): TrainingCycleWeek {
  return {
    id: row.id,
    cycleId: row.cycle_id,
    weekStart: row.week_start,
    theme: row.theme,
  };
}

async function canPlanTeam(context: TrainingCycleContext, teamId: string): Promise<boolean> {
  if (context.role === "club_admin" || context.role === "coordinator") return true;
  if (context.role !== "coach") return false;

  const { data: assignment, error } = await context.supabase
    .from("team_coaches")
    .select("id")
    .eq("club_id", context.clubId)
    .eq("team_id", teamId)
    .eq("coach_id", context.userId)
    .is("revoked_at", null)
    .maybeSingle();
  if (error) throw error;
  return Boolean(assignment);
}

async function teamExistsForClub(context: TrainingCycleContext, teamId: string): Promise<boolean> {
  const { data, error } = await context.supabase
    .from("teams")
    .select("id")
    .eq("id", teamId)
    .eq("club_id", context.clubId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

async function getCycleForPlanner(
  context: TrainingCycleContext,
  cycleId: TrainingCycleId
): Promise<{ id: string; team_id: string } | null> {
  const { data, error } = await context.supabase
    .from("training_cycles")
    .select("id, team_id")
    .eq("id", cycleId)
    .eq("club_id", context.clubId)
    .maybeSingle();
  if (error) throw error;
  if (!data || !(await canPlanTeam(context, data.team_id))) return null;
  return data;
}

export async function listTrainingCyclesAction(
  teamId: string
): Promise<ActionResult<TrainingCycle[]>> {
  try {
    const result = await getTrainingCycleContext();
    if (!result.success) return result;
    if (typeof teamId !== "string" || !UUID_PATTERN.test(teamId)) {
      return { success: false, error: "Identyfikator drużyny jest nieprawidłowy." };
    }
    if (!(await teamExistsForClub(result.context, teamId))) {
      return { success: false, error: "Nie znaleziono drużyny." };
    }

    const { data, error } = await result.context.supabase
      .from("training_cycles")
      .select("id, team_id, name, starts_on, ends_on, goals")
      .eq("club_id", result.context.clubId)
      .eq("team_id", teamId)
      .order("starts_on", { ascending: false });
    if (error) throw error;
    return { success: true, data: (data ?? []).map(mapCycle) };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać planów cyklu."),
    };
  }
}

export async function getTrainingCycleAction(
  cycleId: TrainingCycleId
): Promise<ActionResult<TrainingCycleWithWeeks>> {
  try {
    const result = await getTrainingCycleContext();
    if (!result.success) return result;
    if (typeof cycleId !== "string" || !UUID_PATTERN.test(cycleId)) {
      return { success: false, error: "Identyfikator cyklu jest nieprawidłowy." };
    }

    const { data: cycle, error: cycleError } = await result.context.supabase
      .from("training_cycles")
      .select("id, team_id, name, starts_on, ends_on, goals")
      .eq("id", cycleId)
      .eq("club_id", result.context.clubId)
      .maybeSingle();
    if (cycleError) throw cycleError;
    if (!cycle) {
      return { success: false, error: "Nie znaleziono planu cyklu lub brak dostępu." };
    }

    const { data: weeks, error: weeksError } = await result.context.supabase
      .from("training_cycle_weeks")
      .select("id, cycle_id, week_start, theme")
      .eq("cycle_id", cycleId)
      .eq("club_id", result.context.clubId)
      .order("week_start");
    if (weeksError) throw weeksError;
    return {
      success: true,
      data: { ...mapCycle(cycle), weeks: (weeks ?? []).map(mapCycleWeek) },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać planu cyklu."),
    };
  }
}

function isSaveCycleInput(value: unknown): value is SaveTrainingCycleInput {
  if (!isRecord(value)) return false;
  return (
    (value.id === undefined || (typeof value.id === "string" && UUID_PATTERN.test(value.id))) &&
    typeof value.teamId === "string" &&
    UUID_PATTERN.test(value.teamId) &&
    typeof value.name === "string" &&
    value.name.trim().length >= 2 &&
    value.name.length <= 120 &&
    isValidDate(value.startsOn) &&
    isValidDate(value.endsOn) &&
    value.endsOn >= value.startsOn &&
    (value.goals === undefined ||
      value.goals === null ||
      (typeof value.goals === "string" && value.goals.length <= 2000))
  );
}

export async function saveTrainingCycleAction(
  input: SaveTrainingCycleInput
): Promise<ActionResult<TrainingCycle>> {
  try {
    const result = await getTrainingCycleContext();
    if (!result.success) return result;
    if (!isSaveCycleInput(input)) {
      return { success: false, error: "Dane planu cyklu są nieprawidłowe." };
    }
    const { supabase, clubId } = result.context;
    if (!(await canPlanTeam(result.context, input.teamId))) {
      return { success: false, error: "Brak uprawnień do planowania tej drużyny." };
    }

    const payload = {
      club_id: clubId,
      team_id: input.teamId,
      name: input.name.trim(),
      starts_on: input.startsOn,
      ends_on: input.endsOn,
      goals: input.goals?.trim() || null,
    };
    if (input.id) {
      const { data: existing, error: existingError } = await supabase
        .from("training_cycles")
        .select("id, team_id")
        .eq("id", input.id)
        .eq("club_id", clubId)
        .maybeSingle();
      if (existingError) throw existingError;
      if (!existing || existing.team_id !== input.teamId) {
        return { success: false, error: "Nie znaleziono planu cyklu tej drużyny." };
      }

      const { data, error } = await supabase
        .from("training_cycles")
        .update(payload)
        .eq("id", input.id)
        .eq("club_id", clubId)
        .select("id, team_id, name, starts_on, ends_on, goals")
        .single();
      if (error) throw error;
      return { success: true, data: mapCycle(data) };
    }

    const { data, error } = await supabase
      .from("training_cycles")
      .insert({ ...payload, created_by: result.context.userId })
      .select("id, team_id, name, starts_on, ends_on, goals")
      .single();
    if (error) throw error;
    return { success: true, data: mapCycle(data) };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać planu cyklu."),
    };
  }
}

function isSaveCycleWeekInput(value: unknown): value is SaveTrainingCycleWeekInput {
  return (
    isRecord(value) &&
    typeof value.cycleId === "string" &&
    UUID_PATTERN.test(value.cycleId) &&
    isValidDate(value.weekStart) &&
    isMonday(value.weekStart) &&
    typeof value.theme === "string" &&
    value.theme.trim().length >= 2 &&
    value.theme.length <= 200
  );
}

export async function saveTrainingCycleWeekAction(
  input: SaveTrainingCycleWeekInput
): Promise<ActionResult<TrainingCycleWeek>> {
  try {
    const result = await getTrainingCycleContext();
    if (!result.success) return result;
    if (!isSaveCycleWeekInput(input)) {
      return { success: false, error: "Dane tematu tygodnia są nieprawidłowe." };
    }
    const cycle = await getCycleForPlanner(result.context, input.cycleId);
    if (!cycle) return { success: false, error: "Nie znaleziono planu cyklu lub brak dostępu." };

    const { data, error } = await result.context.supabase
      .from("training_cycle_weeks")
      .upsert(
        {
          club_id: result.context.clubId,
          cycle_id: input.cycleId,
          week_start: input.weekStart,
          theme: input.theme.trim(),
        },
        { onConflict: "cycle_id,week_start" }
      )
      .select("id, cycle_id, week_start, theme")
      .single();
    if (error) throw error;
    return { success: true, data: mapCycleWeek(data) };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać tematu tygodnia."),
    };
  }
}

export async function deleteTrainingCycleWeekAction(
  weekId: TrainingCycleWeekId
): Promise<ActionResult<{ id: string }>> {
  try {
    const result = await getTrainingCycleContext();
    if (!result.success) return result;
    if (typeof weekId !== "string" || !UUID_PATTERN.test(weekId)) {
      return { success: false, error: "Identyfikator tygodnia jest nieprawidłowy." };
    }

    const { data: week, error: weekError } = await result.context.supabase
      .from("training_cycle_weeks")
      .select("id, cycle_id")
      .eq("id", weekId)
      .eq("club_id", result.context.clubId)
      .maybeSingle();
    if (weekError) throw weekError;
    if (!week || !(await getCycleForPlanner(result.context, week.cycle_id))) {
      return { success: false, error: "Nie znaleziono tematu tygodnia lub brak dostępu." };
    }

    const { error } = await result.context.supabase
      .from("training_cycle_weeks")
      .delete()
      .eq("id", weekId)
      .eq("club_id", result.context.clubId);
    if (error) throw error;
    return { success: true, data: { id: weekId } };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się usunąć tematu tygodnia."),
    };
  }
}

export async function getTrainingCycleThemeForDateAction(
  teamId: string,
  date: string
): Promise<ActionResult<string | null>> {
  try {
    const result = await getTrainingCycleContext();
    if (!result.success) return result;
    if (
      typeof teamId !== "string" ||
      !UUID_PATTERN.test(teamId) ||
      !isValidDate(date)
    ) {
      return { success: false, error: "Drużyna lub data są nieprawidłowe." };
    }
    if (!(await teamExistsForClub(result.context, teamId))) {
      return { success: false, error: "Nie znaleziono drużyny." };
    }

    const { data: cycle, error: cycleError } = await result.context.supabase
      .from("training_cycles")
      .select("id")
      .eq("club_id", result.context.clubId)
      .eq("team_id", teamId)
      .lte("starts_on", date)
      .gte("ends_on", date)
      .order("starts_on", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (cycleError) throw cycleError;
    if (!cycle) return { success: true, data: null };

    const day = new Date(`${date}T00:00:00.000Z`);
    const daysSinceMonday = (day.getUTCDay() + 6) % 7;
    day.setUTCDate(day.getUTCDate() - daysSinceMonday);
    const weekStart = day.toISOString().slice(0, 10);
    const { data: week, error: weekError } = await result.context.supabase
      .from("training_cycle_weeks")
      .select("theme")
      .eq("club_id", result.context.clubId)
      .eq("cycle_id", cycle.id)
      .eq("week_start", weekStart)
      .maybeSingle();
    if (weekError) throw weekError;
    return { success: true, data: week?.theme ?? null };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się pobrać tematu treningu."),
    };
  }
}
