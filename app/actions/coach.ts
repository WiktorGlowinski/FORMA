"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  INJURY_KINDS,
  type AbsenceReason,
  type EvaluationScore,
  type InjuryKind,
  type Mark,
} from "@/components/coach/data";
import {
  canManageTraining,
  canEditTrainingEvaluations,
  canAccessTraining,
  canReviewTraining,
  COORDINATOR_READ_ONLY_EVALUATION_ERROR,
  isCoordinatorUser,
} from "@/lib/training-access";
import { getActiveStaff } from "@/lib/access";
import { buildSurveyRows } from "@/lib/survey-rows";
import { hasLowMoodInRecentSurveys } from "@/lib/wellbeing";

type Relation<T> = T | T[] | null;

type TrainingListRow = {
  id: string;
  team_id: string;
  lead_coach_id: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  topic: string | null;
  main_goal: string | null;
  training_type: string | null;
  planned_rpe: number | null;
  organizational_note: string | null;
  status: string | null;
  evaluation_status?: string | null;
  teams: Relation<{ id: string; name: string }>;
  lead_coach: Relation<{ full_name: string | null }>;
};

type TrainingEvaluationRow = {
  player_id: string;
  is_present: boolean;
  score: EvaluationScore | null;
  absence_reason: AbsenceReason | null;
  is_guest: boolean;
  comment?: string | null;
};

type SurveyRow = {
  is_completed: boolean;
  fatigue: number | null;
  satisfaction: number | null;
  feedback_note: string | null;
  expires_at: string | null;
  players: Relation<{
    first_name: string;
    last_name: string;
    jersey_number: number | null;
  }>;
};

type EvaluationPlayer = {
  id: string;
  firstName: string;
  lastName: string;
  jerseyNumber: number;
  role: "Zawodnik";
  avatarUrl: string | null;
  parentName: string | null;
  parentPhone: string | null;
  phone: string | null;
  isGuest: boolean;
};

function getInjuryKindFromComment(comment: string | null | undefined): InjuryKind | null {
  const firstLine = comment?.split(/\r?\n/, 1)[0] || "";
  if (!firstLine.startsWith("Uraz: ")) return null;
  const value = firstLine.slice("Uraz: ".length);
  return (
    INJURY_KINDS.find(
      (kind) =>
        kind.id === value ||
        kind.label.localeCompare(value, "pl", { sensitivity: "base" }) === 0
    )?.id ?? null
  );
}

function getEvaluationNote(comment: string | null | undefined): string {
  if (!comment) return "";
  const noteMarker = "Notatka: ";
  const markerIndex = comment.indexOf(noteMarker);
  return markerIndex < 0 ? "" : comment.slice(markerIndex + noteMarker.length).trim();
}

function createEvaluationComment(mark: Mark, note: string): string | null {
  const parts: string[] = [];
  if (mark.type === "absence" && mark.reason === "injury" && mark.injury) {
    const injury = INJURY_KINDS.find((kind) => kind.id === mark.injury);
    parts.push(`Uraz: ${injury?.label || mark.injury}`);
  }
  if (note.trim()) parts.push(`Notatka: ${note.trim()}`);
  return parts.length > 0 ? parts.join("\n") : null;
}

export interface DbTrainingCard {
  id: string;
  teamId: string;
  teamName: string;
  date: string;
  startTime: string;
  endTime: string;
  place: string;
  status: string;
  topic?: string;
  mainGoal?: string;
  trainingType?: string;
  plannedRpe: number | null;
  organizationalNote?: string;
  evaluatedCount: number;
  evaluatedPlayerIds: string[];
  totalPlayers: number;
  guestCount: number;
  leadCoachId: string | null;
  leadCoachName: string;
  isOwner: boolean;
  canReview?: boolean;
  reviewCompleted?: boolean;
  canCompare?: boolean;
  reviewStatus?: "in_progress" | "completed" | null;
}

export interface SurveyStatusItem {
  id: string;
  playerId: string;
  playerName: string;
  jerseyNumber: number | null;
  isCompleted: boolean;
  fatigue: number | null;
  satisfaction: number | null;
  feedbackNote?: string | null;
  surveyUrl: string;
}

export interface SurveySummary {
  isExpired: boolean;
  expiresAt: string | null;
  totalSurveys: number;
  completedSurveys: number;
  responseRate: number;
  avgFatigue: number | null;
  avgSatisfaction: number | null;
  notes: Array<{
    playerName: string;
    jerseyNumber: number | null;
    fatigue: number;
    satisfaction: number;
    feedbackNote: string;
  }>;
}

export interface CoachAlertItem {
  playerId: string;
  playerName: string;
  jerseyNumber: number | null;
  teamName: string;
  type: "negative_streak" | "positive_streak" | "high_fatigue" | "injury" | "low_mood";
  badgeText: string;
  description: string;
  severity: "danger" | "warning" | "positive";
}

export interface CoachField {
  id: string;
  name: string;
}

export type CoachRpePeriod = 7 | 14 | 30;

export interface CoachLockerStatus {
  playerId: string;
  playerName: string;
  status: "ready" | "warning" | "danger" | "no_data" | "not_applicable";
  acwr: number | null;
  recentRpe: number | null;
  rpeReadings: number;
  isKids3Only: boolean;
}

export interface CoachSurveyTrainingStatus {
  trainingId: string;
  date: string;
  startTime: string | null;
  teamName: string;
  topic: string | null;
  surveyEnabled: boolean;
  issued: number;
  completed: number;
  missing: number;
  isCreated: boolean;
  isValid: boolean;
}

export interface CoachAnalyticsData {
  periodStart: string;
  periodEnd: string;
  teams: Array<{ id: string; name: string }>;
  scoreTrend: Array<{ date: string; plus: number; zero: number; minus: number }>;
  wellbeingTrend: Array<{
    date: string;
    fatigue: number | null;
    satisfaction: number | null;
    mood: number | null;
    enjoyment: number | null;
    belonging: number | null;
  }>;
  surveyCompletion: {
    completed: number;
    issued: number;
    rate: number;
    trainingsWithIssues: CoachSurveyTrainingStatus[];
  };
  lockerStatusesByPeriod: Record<CoachRpePeriod, CoachLockerStatus[]>;
  teamWellbeing?: {
    avgFatigue: number | null;
    avgSatisfaction: number | null;
    avgMood: number | null;
    avgEnjoyment: number | null;
    avgBelonging: number | null;
    responseCounts: {
      fatigue: number;
      satisfaction: number;
      mood: number;
      enjoyment: number;
      belonging: number;
    };
    surveyCount: number;
  };
  planVsReality: {
    date: string | null;
    plannedRpe: number | null;
    actualRpe: number | null;
    delta: number | null;
  };
  signals: Array<{
    playerId: string;
    playerName: string;
    teamName: string;
    kind: "negative_streak" | "high_fatigue" | "injury" | "low_mood";
    label: string;
    description: string;
  }>;
}

function escapeLikeTerm(value: string) {
  return value
    .replace(/[\\%_]/g, "\\$&")
    .replace(/[(),]/g, " ")
    .trim()
    .slice(0, 80);
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return fallback;
}

export async function getCoachAnalyticsAction(): Promise<{
  success: boolean;
  data?: CoachAnalyticsData;
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji." };
    const supabase = await createClient();
    const user = staff.user;

    const { data: assignments, error: assignmentError } = await supabase
      .from("team_coaches")
      .select("team_id, teams!inner(id, name, is_active)")
      .eq("coach_id", user.id)
      .is("revoked_at", null);
    if (assignmentError) throw assignmentError;

    const assignedTeams = (assignments || [])
      .map((assignment) => {
        const team = Array.isArray(assignment.teams) ? assignment.teams[0] : assignment.teams;
        return team && team.is_active ? { id: team.id, name: team.name } : null;
      })
      .filter((team): team is { id: string; name: string } => team !== null);
    const teamIds = assignedTeams.map((team) => team.id);

    const periodEnd = new Date();
    const periodStart = new Date(periodEnd);
    periodStart.setDate(periodStart.getDate() - 30);
    const periodStartIso = periodStart.toISOString().slice(0, 10);
    const periodEndIso = periodEnd.toISOString().slice(0, 10);
    const getRpePeriodStart = (days: CoachRpePeriod) => {
      const start = new Date(periodEnd);
      start.setDate(start.getDate() - (days - 1));
      return start.toISOString().slice(0, 10);
    };
    const rpePeriodStarts: Record<CoachRpePeriod, string> = {
      7: getRpePeriodStart(7),
      14: getRpePeriodStart(14),
      30: getRpePeriodStart(30),
    };

    if (teamIds.length === 0) {
      return {
        success: true,
        data: {
          periodStart: periodStartIso,
          periodEnd: periodEndIso,
          teams: [],
          scoreTrend: [],
          wellbeingTrend: [],
          surveyCompletion: { completed: 0, issued: 0, rate: 0, trainingsWithIssues: [] },
          lockerStatusesByPeriod: { 7: [], 14: [], 30: [] },
          teamWellbeing: {
            avgFatigue: null,
            avgSatisfaction: null,
            avgMood: null,
            avgEnjoyment: null,
            avgBelonging: null,
            responseCounts: {
              fatigue: 0,
              satisfaction: 0,
              mood: 0,
              enjoyment: 0,
              belonging: 0,
            },
            surveyCount: 0,
          },
          planVsReality: { date: null, plannedRpe: null, actualRpe: null, delta: null },
          signals: [],
        },
      };
    }

    const [trainingsRes, playersRes] = await Promise.all([
      supabase
        .from("trainings")
        .select("id, team_id, date, start_time, topic, survey_enabled, status, planned_rpe")
        .in("team_id", teamIds)
        .gte("date", periodStartIso)
        .lte("date", periodEndIso)
        .eq("status", "completed")
        .order("date"),
      supabase
        .from("players")
        .select("id, first_name, last_name, current_team_id")
        .in("current_team_id", teamIds)
        .eq("is_active", true),
    ]);
    if (trainingsRes.error) throw trainingsRes.error;
    if (playersRes.error) throw playersRes.error;

    const trainings = trainingsRes.data || [];
    const trainingIds = trainings.map((training) => training.id);
    const [evaluationsRes, surveysRes] = await Promise.all([
      trainingIds.length > 0
        ? supabase
            .from("evaluations")
            .select("training_id, player_id, is_present, score, absence_reason, created_at")
            .in("training_id", trainingIds)
        : Promise.resolve({ data: [], error: null }),
      trainingIds.length > 0
        ? supabase
            .from("post_training_surveys")
            .select("training_id, player_id, is_completed, expires_at, survey_variant, fatigue, satisfaction, mood, enjoyment, belonging")
            .in("training_id", trainingIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (evaluationsRes.error) throw evaluationsRes.error;
    if (surveysRes.error) throw surveysRes.error;

    const teamNameById = new Map(assignedTeams.map((team) => [team.id, team.name]));
    const dateByTrainingId = new Map(trainings.map((training) => [training.id, training.date]));
    const evaluationsByTraining = new Map<string, typeof evaluationsRes.data>();
    (evaluationsRes.data || []).forEach((evaluation) => {
      const rows = evaluationsByTraining.get(evaluation.training_id) || [];
      rows.push(evaluation);
      evaluationsByTraining.set(evaluation.training_id, rows);
    });
    const scoreByDate = new Map<string, { plus: number; zero: number; minus: number }>();
    trainings.forEach((training) => {
      const current = scoreByDate.get(training.date) || { plus: 0, zero: 0, minus: 0 };
      (evaluationsByTraining.get(training.id) || []).forEach((row) => {
        if (!row.is_present) return;
        if (row.score === "+") current.plus += 1;
        else if (row.score === "0") current.zero += 1;
        else if (row.score === "-") current.minus += 1;
      });
      scoreByDate.set(training.date, current);
    });
    const scoreTrend = Array.from(scoreByDate, ([date, scores]) => ({ date, ...scores }));

    const surveysByDate = new Map<
      string,
      {
        fatigue: number[];
        satisfaction: number[];
        mood: number[];
        enjoyment: number[];
        belonging: number[];
      }
    >();
    (surveysRes.data || []).filter((survey) => survey.is_completed).forEach((survey) => {
      const date = dateByTrainingId.get(survey.training_id);
      if (!date) return;
      const current = surveysByDate.get(date) || {
        fatigue: [],
        satisfaction: [],
        mood: [],
        enjoyment: [],
        belonging: [],
      };
      if (survey.fatigue != null) current.fatigue.push(survey.fatigue);
      if (survey.satisfaction != null) current.satisfaction.push(survey.satisfaction);
      if (survey.mood != null) current.mood.push(survey.mood);
      if (survey.enjoyment != null) current.enjoyment.push(survey.enjoyment);
      if (survey.belonging != null) current.belonging.push(survey.belonging);
      surveysByDate.set(date, current);
    });
    const average = (values: number[]) =>
      values.length > 0 ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : null;
    const wellbeingTrend = Array.from(surveysByDate.keys())
      .sort()
      .map((date) => {
        const values = surveysByDate.get(date);
        return {
          date,
          fatigue: average(values?.fatigue || []),
          satisfaction: average(values?.satisfaction || []),
          mood: average(values?.mood || []),
          enjoyment: average(values?.enjoyment || []),
          belonging: average(values?.belonging || []),
        };
      });

    const issuedSurveys = surveysRes.data || [];
    const completedSurveys = issuedSurveys.filter((survey) => survey.is_completed).length;
    const playerById = new Map((playersRes.data || []).map((player) => [player.id, player]));
    const completedSurveyRows = issuedSurveys.filter(
      (survey) => survey.is_completed && survey.fatigue != null
    );
    const completedSurveysByPlayer = new Map<string, typeof issuedSurveys>();
    issuedSurveys.forEach((survey) => {
      if (!survey.is_completed) return;
      const playerSurveys = completedSurveysByPlayer.get(survey.player_id) || [];
      playerSurveys.push(survey);
      completedSurveysByPlayer.set(survey.player_id, playerSurveys);
    });
    const fatigueByPlayer = new Map<string, Array<{ date: string; value: number }>>();
    const acwrFatigueByPlayer = new Map<string, Array<{ date: string; value: number }>>();
    completedSurveyRows.forEach((survey) => {
      const date = dateByTrainingId.get(survey.training_id);
      if (!date) return;
      const values = fatigueByPlayer.get(survey.player_id) || [];
      values.push({ date, value: survey.fatigue as number });
      fatigueByPlayer.set(survey.player_id, values);
      if (survey.survey_variant !== "kids_3") {
        const acwrValues = acwrFatigueByPlayer.get(survey.player_id) || [];
        acwrValues.push({ date, value: survey.fatigue as number });
        acwrFatigueByPlayer.set(survey.player_id, acwrValues);
      }
    });
    const averageValue = (values: number[]) =>
      values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    const getLockerStatuses = (periodDays: CoachRpePeriod): CoachLockerStatus[] =>
      (playersRes.data || []).map((player) => {
        const playerCompletedSurveys = completedSurveysByPlayer.get(player.id) || [];
        const isKids3Only =
          playerCompletedSurveys.length > 0 &&
          playerCompletedSurveys.every((survey) => survey.survey_variant === "kids_3");
        const playerFatigue = fatigueByPlayer.get(player.id) || [];
        const recentValues = playerFatigue
          .filter((item) => item.date >= rpePeriodStarts[periodDays])
          .map((item) => item.value);
        const recentRpe = averageValue(recentValues);
        const acwrValues = acwrFatigueByPlayer.get(player.id) || [];
        const recentAcwrValues = acwrValues
          .filter((item) => item.date >= rpePeriodStarts[periodDays])
          .map((item) => item.value);
        const baseRpe = averageValue(acwrValues.map((item) => item.value));
        const acuteRpe = averageValue(recentAcwrValues);
        const acwr =
          !isKids3Only && acuteRpe != null && baseRpe != null && baseRpe > 0
            ? Number((acuteRpe / baseRpe).toFixed(2))
            : null;
        return {
          playerId: player.id,
          playerName: `${player.first_name} ${player.last_name}`,
          status:
            isKids3Only
              ? "not_applicable"
              : acwr == null
              ? "no_data"
              : acwr <= 1.2
                ? "ready"
                : acwr <= 1.5
                  ? "warning"
                  : "danger",
          acwr,
          recentRpe: recentRpe == null ? null : Number(recentRpe.toFixed(1)),
          rpeReadings: recentValues.length,
          isKids3Only,
        };
      });
    const lockerStatusesByPeriod: Record<CoachRpePeriod, CoachLockerStatus[]> = {
      7: getLockerStatuses(7),
      14: getLockerStatuses(14),
      30: getLockerStatuses(30),
    };
    const completedList = issuedSurveys.filter((survey) => survey.is_completed);
    const fatigueResponses = completedList
      .map((survey) => survey.fatigue)
      .filter((value): value is number => value != null);
    const satisfactionResponses = completedList
      .map((survey) => survey.satisfaction)
      .filter((value): value is number => value != null);
    const moodResponses = completedList
      .map((survey) => survey.mood)
      .filter((value): value is number => value != null);
    const enjoymentResponses = completedList
      .map((survey) => survey.enjoyment)
      .filter((value): value is number => value != null);
    const belongingResponses = completedList
      .map((survey) => survey.belonging)
      .filter((value): value is number => value != null);
    const teamWellbeing = {
      avgFatigue: average(fatigueResponses),
      avgSatisfaction: average(satisfactionResponses),
      avgMood: average(moodResponses),
      avgEnjoyment: average(enjoymentResponses),
      avgBelonging: average(belongingResponses),
      responseCounts: {
        fatigue: fatigueResponses.length,
        satisfaction: satisfactionResponses.length,
        mood: moodResponses.length,
        enjoyment: enjoymentResponses.length,
        belonging: belongingResponses.length,
      },
      surveyCount: completedList.length,
    };
    const latestTraining = trainings.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
    const latestValues = latestTraining
      ? completedSurveyRows
          .filter((survey) => survey.training_id === latestTraining.id)
          .map((survey) => survey.fatigue as number)
      : [];
    const actualRpe = latestValues.length
      ? Number((latestValues.reduce((sum, value) => sum + value, 0) / latestValues.length).toFixed(1))
      : null;
    const evaluationsByPlayer = new Map<string, typeof evaluationsRes.data>();
    (evaluationsRes.data || []).forEach((evaluation) => {
      const rows = evaluationsByPlayer.get(evaluation.player_id) || [];
      rows.push(evaluation);
      evaluationsByPlayer.set(evaluation.player_id, rows);
    });
    const signals: CoachAnalyticsData["signals"] = [];
    evaluationsByPlayer.forEach((rows, playerId) => {
      const player = playerById.get(playerId);
      if (!player) return;
      const sorted = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
      const recentScores = sorted.filter((row) => row.is_present && row.score).slice(0, 3);
      if (recentScores.length >= 3 && recentScores.every((row) => row.score === "-")) {
        signals.push({
          playerId,
          playerName: `${player.first_name} ${player.last_name}`,
          teamName: teamNameById.get(player.current_team_id || "") || "Drużyna",
          kind: "negative_streak",
          label: "Seria ocen −",
          description: "Trzy ostatnie oceny są poniżej typowego poziomu.",
        });
      }
      const latestInjury = sorted.find((row) => !row.is_present && row.absence_reason === "injury");
      if (latestInjury) {
        signals.push({
          playerId,
          playerName: `${player.first_name} ${player.last_name}`,
          teamName: teamNameById.get(player.current_team_id || "") || "Drużyna",
          kind: "injury",
          label: "Kontuzja",
          description: "Ostatnia odnotowana absencja wynikała z kontuzji.",
        });
      }
    });

    const surveysByTraining = new Map<string, typeof issuedSurveys>();
    issuedSurveys.forEach((survey) => {
      const rows = surveysByTraining.get(survey.training_id) || [];
      rows.push(survey);
      surveysByTraining.set(survey.training_id, rows);
    });
    const trainingsWithIssues: CoachSurveyTrainingStatus[] = trainings
      .slice()
      .sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        if (byDate !== 0) return byDate;
        return (b.start_time || "").localeCompare(a.start_time || "");
      })
      .map((training) => {
        const rows = surveysByTraining.get(training.id) || [];
        const issued = rows.length;
        const completed = rows.filter((row) => row.is_completed).length;
        const missing = issued - completed;
        const isCreated = issued > 0;
        const incompleteRows = rows.filter((row) => !row.is_completed);
        const isValid =
          isCreated &&
          (incompleteRows.length > 0
            ? incompleteRows.some((row) => !row.expires_at || new Date(row.expires_at) >= periodEnd)
            : rows.some((row) => !row.expires_at || new Date(row.expires_at) >= periodEnd));

        return {
          trainingId: training.id,
          date: training.date,
          startTime: training.start_time ? training.start_time.slice(0, 5) : null,
          teamName: teamNameById.get(training.team_id) || "Drużyna",
          topic: training.topic || null,
          surveyEnabled: training.survey_enabled !== false,
          issued,
          completed,
          missing,
          isCreated,
          isValid,
        };
      })
      .filter((item) => !item.isCreated || item.missing > 0);

    return {
      success: true,
      data: {
        periodStart: periodStartIso,
        periodEnd: periodEndIso,
        teams: assignedTeams,
        scoreTrend,
        wellbeingTrend,
        surveyCompletion: {
          completed: completedSurveys,
          issued: issuedSurveys.length,
          rate: issuedSurveys.length > 0 ? Math.round((completedSurveys / issuedSurveys.length) * 100) : 0,
          trainingsWithIssues,
        },
        lockerStatusesByPeriod,
        teamWellbeing,
        planVsReality: {
          date: latestTraining?.date || null,
          plannedRpe: latestTraining?.planned_rpe || null,
          actualRpe,
          delta:
            latestTraining?.planned_rpe != null && actualRpe != null
              ? Number((actualRpe - latestTraining.planned_rpe).toFixed(1))
              : null,
        },
        signals,
      },
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udało się przygotować analizy zespołu.") };
  }
}



export async function getCoachFieldsAction(): Promise<{
  success: boolean;
  fields: CoachField[];
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) {
      return { success: false, error: "Brak aktywnej sesji użytkownika.", fields: [] };
    }
    if (!staff.profile.club_id) {
      return { success: false, error: "Brak przypisanego klubu.", fields: [] };
    }

    const supabase = await createClient();
    const { data: fields, error } = await supabase
      .from("club_fields")
      .select("id, name")
      .eq("club_id", staff.profile.club_id)
      .eq("is_active", true)
      .order("name");

    if (error) throw error;
    return { success: true, fields: fields || [] };
  } catch (err: unknown) {
    console.error("Błąd getCoachFieldsAction:", err);
    return {
      success: false,
      error: getErrorMessage(err, "Nie udało się pobrać listy boisk."),
      fields: [],
    };
  }
}

async function getPendingSurveyLinks(trainingId: string) {
  const { data: surveys, error } = await supabaseAdmin
    .from("post_training_surveys")
    .select("token, survey_variant, recipient, players!inner(first_name, last_name)")
    .eq("training_id", trainingId)
    .eq("is_completed", false)
    .gt("expires_at", new Date().toISOString());

  if (error) throw error;
  return (surveys || []).map((survey: {
    token: string;
    survey_variant: "kids_3" | "kids_5" | "standard" | null;
    recipient: "player" | "parent" | null;
    players: Relation<{ first_name: string; last_name: string }>;
  }) => {
    const player = Array.isArray(survey.players) ? survey.players[0] : survey.players;
    return {
      playerName: player ? `${player.first_name} ${player.last_name}` : "Zawodnik",
      url: `/ankieta/${survey.token}`,
      surveyVariant: survey.survey_variant ?? "standard",
      recipient: survey.recipient === "parent" ? ("parent" as const) : ("player" as const),
    };
  });
}

export interface GuestCandidatePlayer {
  id: string;
  firstName: string;
  lastName: string;
  jerseyNumber: number | null;
  avatarUrl: string | null;
  teamName: string;
  ageGroup: string | null;
}

/**
 * 1. Pobiera listę jednostek treningowych i zespołów przypisanych do zalogowanego trenera
 */
export async function getCoachTrainingsAction() {
  try {
    const staff = await getActiveStaff();
    if (!staff) {
      return { success: false, error: "Brak aktywnej sesji użytkownika.", trainings: [], teams: [] };
    }
    const supabase = await createClient();
    const user = staff.user;

    const { data: assignments, error: assignErr } = await supabase
      .from("team_coaches")
      .select(`
        team_id,
        is_primary,
        teams (
          id,
          name,
          age_group,
          is_active
        )
      `)
      .eq("coach_id", user.id)
      .is("revoked_at", null);

    if (assignErr) {
      console.error("Błąd zapytania team_coaches:", assignErr.message);
    }

    const assignedTeams = (assignments || [])
      .map((item: { teams: Relation<{ id: string; name: string; is_active: boolean }> }) => {
        const team = Array.isArray(item.teams) ? item.teams[0] : item.teams;
        return team && team.is_active ? { id: team.id, name: team.name } : null;
      })
      .filter((t): t is { id: string; name: string } => t !== null);

    const teamIds = assignedTeams.map((t) => t.id);

    if (teamIds.length === 0) {
      return {
        success: true,
        currentCoachId: user.id,
        trainings: [],
        teams: [],
      };
    }

    const [trainingsRes, squadRes] = await Promise.all([
      supabase
        .from("trainings")
        .select(`
          id,
          team_id,
          lead_coach_id,
          date,
          start_time,
          end_time,
          location,
          topic,
          main_goal,
          training_type,
          planned_rpe,
          organizational_note,
          status,
          evaluation_status,
          teams ( id, name ),
          lead_coach:profiles!trainings_lead_coach_id_fkey ( full_name )
        `)
        .in("team_id", teamIds)
        .order("date", { ascending: false })
        .limit(40),
      supabase
        .from("players")
        .select("current_team_id")
        .in("current_team_id", teamIds)
        .eq("is_active", true),
    ]);

    if (trainingsRes.error) throw trainingsRes.error;
    if (squadRes.error) throw squadRes.error;

    const trainings = (trainingsRes.data || []) as TrainingListRow[];
    const trainingIds = trainings.map((t) => t.id);

    const [evalsRes, reviewersRes] = trainingIds.length > 0
      ? await Promise.all([
          supabase
            .from("evaluations")
            .select("training_id, player_id, is_present, score, absence_reason, is_guest")
            .in("training_id", trainingIds),
          supabase
            .from("training_reviewers")
            .select("training_id, reviewer_id, completed_at")
            .in("training_id", trainingIds),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];

    if (evalsRes.error) throw evalsRes.error;
    if (reviewersRes.error) throw reviewersRes.error;

    const reviewersByTraining = new Map<
      string,
      Array<{ reviewer_id: string; completed_at: string | null }>
    >();
    for (const rev of reviewersRes.data || []) {
      const list = reviewersByTraining.get(rev.training_id) || [];
      list.push(rev);
      reviewersByTraining.set(rev.training_id, list);
    }

    const allEvaluations = evalsRes.data || [];
    const evaluationsByTraining = new Map<string, typeof allEvaluations>();
    for (const evaluation of allEvaluations) {
      const trainingEvaluations = evaluationsByTraining.get(evaluation.training_id) || [];
      trainingEvaluations.push(evaluation);
      evaluationsByTraining.set(evaluation.training_id, trainingEvaluations);
    }

    const playersCountByTeam: Record<string, number> = {};
    (squadRes.data || []).forEach((p: { current_team_id: string | null }) => {
      if (p.current_team_id) {
        playersCountByTeam[p.current_team_id] = (playersCountByTeam[p.current_team_id] || 0) + 1;
      }
    });

    const formattedTrainings: DbTrainingCard[] = trainings.map((t) => {
      const tId = t.team_id;
      const teamObj = Array.isArray(t.teams) ? t.teams[0] : t.teams;
      const coachProfile = Array.isArray(t.lead_coach) ? t.lead_coach[0] : t.lead_coach;

      const isOwner = !t.lead_coach_id || t.lead_coach_id === user.id;
      const leadCoachName = coachProfile?.full_name || (isOwner ? "Twój profil" : "Inny trener");
      const trainingReviewers = reviewersByTraining.get(t.id) || [];
      const userReviewer = trainingReviewers.find((r) => r.reviewer_id === user.id);
      const hasCompletedReviewer = trainingReviewers.some((r) => Boolean(r.completed_at));
      const canReview =
        t.status !== "cancelled" &&
        t.lead_coach_id !== null &&
        t.lead_coach_id !== user.id;
      const reviewCompleted = Boolean(userReviewer?.completed_at);
      const canCompare =
        t.evaluation_status === "completed" &&
        hasCompletedReviewer &&
        (!userReviewer || reviewCompleted);
      const reviewStatus: "in_progress" | "completed" | null = hasCompletedReviewer
        ? "completed"
        : trainingReviewers.length > 0
          ? "in_progress"
          : null;

      const trainingEvals = evaluationsByTraining.get(t.id) || [];
      let guestCount = 0;
      let evaluatedCount = 0;
      const evaluatedPlayerIds: string[] = [];
      for (const evaluation of trainingEvals) {
        if (evaluation.is_guest) guestCount += 1;
        if (evaluation.score !== null || (!evaluation.is_present && evaluation.absence_reason !== null)) {
          evaluatedCount += 1;
          evaluatedPlayerIds.push(evaluation.player_id);
        }
      }
      const baseTeamCount = playersCountByTeam[tId] || 0;
      const totalPlayers = baseTeamCount + guestCount;

      return {
        id: t.id,
        teamId: tId,
        teamName: teamObj?.name || "Brak nazwy",
        date: t.date,
        startTime: t.start_time?.slice(0, 5) || "17:30",
        endTime: t.end_time?.slice(0, 5) || "18:45",
        place: t.location || "Boisko główne",
        topic: t.topic || undefined,
        mainGoal: t.main_goal || undefined,
        trainingType: t.training_type || undefined,
        plannedRpe: t.planned_rpe,
        organizationalNote: t.organizational_note || undefined,
        status: t.status || "scheduled",
        evaluatedCount,
        evaluatedPlayerIds,
        totalPlayers,
        guestCount,
        leadCoachId: t.lead_coach_id,
        leadCoachName,
        isOwner,
        canReview,
        reviewCompleted,
        canCompare,
        reviewStatus,
      };
    });

    return {
      success: true,
      currentCoachId: user.id,
      trainings: formattedTrainings,
      teams: assignedTeams,
    };
  } catch (err: unknown) {
    console.error("Błąd getCoachTrainingsAction:", err);
    return { success: false, error: getErrorMessage(err, "Nie udalo sie wykonac operacji."), trainings: [], teams: [] };
  }
}

/**
 * 2. Tworzy nową jednostkę treningową
 */
export async function createTrainingAction(payload: {
  teamId: string;
  date: string;
  startTime: string;
  endTime: string;
  fieldId: string;
  topic?: string;
  mainGoal?: string;
  trainingType?: string;
  plannedRpe?: number;
  organizationalNote?: string;
}) {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
      return { success: false, error: "Data treningu jest nieprawidłowa." };
    }

    const [year, month, day] = payload.date.split("-").map(Number);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    if (
      parsedDate.getUTCFullYear() !== year ||
      parsedDate.getUTCMonth() !== month - 1 ||
      parsedDate.getUTCDate() !== day
    ) {
      return { success: false, error: "Data treningu jest nieprawidłowa." };
    }

    const staff = await getActiveStaff();
    if (!staff) {
      return { success: false, error: "Brak aktywnej sesji trenera." };
    }
    const supabase = await createClient();
    const user = staff.user;

    const { data: assignment } = await supabase
      .from("team_coaches")
      .select("id")
      .eq("team_id", payload.teamId)
      .eq("coach_id", user.id)
      .is("revoked_at", null)
      .maybeSingle();

    if (!assignment) {
      return { success: false, error: "Nie masz uprawnień do planowania jednostek dla tej drużyny." };
    }

    const { data: team, error: teamErr } = await supabase
      .from("teams")
      .select("club_id")
      .eq("id", payload.teamId)
      .single();

    if (teamErr || !team) {
      return { success: false, error: "Nie znaleziono drużyny." };
    }

    const { data: field, error: fieldErr } = await supabase
      .from("club_fields")
      .select("name")
      .eq("id", payload.fieldId)
      .eq("club_id", team.club_id)
      .eq("is_active", true)
      .maybeSingle();

    if (fieldErr) throw fieldErr;
    if (!field) {
      return { success: false, error: "Wybrane boisko jest niedostępne. Wybierz boisko z listy." };
    }

    const { data, error } = await supabase
      .from("trainings")
      .insert({
        club_id: team.club_id,
        team_id: payload.teamId,
        lead_coach_id: user.id,
        date: payload.date,
        start_time: payload.startTime,
        end_time: payload.endTime,
        location: field.name,
        topic: payload.topic || null,
        main_goal: payload.mainGoal || null,
        training_type: payload.trainingType?.trim().slice(0, 100) || null,
        planned_rpe: payload.plannedRpe ?? null,
        organizational_note: payload.organizationalNote || null,
        status: "scheduled",
        evaluation_status: "unrated",
        survey_enabled: false,
      })
      .select("id")
      .single();

    if (error) throw error;

    revalidatePath("/trener");
    return { success: true, trainingId: data.id };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udalo sie wykonac operacji.") };
  }
}

export async function updateTrainingDetailsAction(input: {
  trainingId: string;
  topic: string;
  mainGoal: string;
  trainingType: string;
  plannedRpe: number | null;
  organizationalNote: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (
      !input ||
      typeof input !== "object" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.trainingId) ||
      typeof input.topic !== "string" ||
      input.topic.length > 200 ||
      typeof input.mainGoal !== "string" ||
      input.mainGoal.length > 500 ||
      typeof input.trainingType !== "string" ||
      input.trainingType.length > 100 ||
      typeof input.organizationalNote !== "string" ||
      input.organizationalNote.length > 1000 ||
      (input.plannedRpe !== null &&
        (typeof input.plannedRpe !== "number" ||
          !Number.isInteger(input.plannedRpe) ||
          input.plannedRpe < 1 ||
          input.plannedRpe > 5))
    ) {
      return { success: false, error: "Dane treningu są nieprawidłowe." };
    }

    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji." };
    const supabase = await createClient();
    const user = staff.user;

    const { data: training, error: fetchError } = await supabase
      .from("trainings")
      .select("id, club_id, lead_coach_id")
      .eq("id", input.trainingId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!training) {
      return { success: false, error: "Nie znaleziono treningu." };
    }
    if (
      training.lead_coach_id !== user.id ||
      staff.profile.club_id !== training.club_id
    ) {
      return { success: false, error: "Tylko trener prowadzący może edytować ten trening." };
    }

    const { data: updatedTraining, error: updateError } = await supabase
      .from("trainings")
      .update({
        topic: input.topic.trim() || null,
        main_goal: input.mainGoal.trim() || null,
        training_type: input.trainingType.trim() || null,
        planned_rpe: input.plannedRpe,
        organizational_note: input.organizationalNote.trim() || null,
      })
      .eq("id", input.trainingId)
      .eq("club_id", training.club_id)
      .eq("lead_coach_id", user.id)
      .select("id")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updatedTraining) {
      return { success: false, error: "Nie udało się zapisać zmian treningu." };
    }

    revalidatePath("/trener");
    return { success: true };
  } catch (err: unknown) {
    console.error("Błąd aktualizacji danych treningu:", getErrorMessage(err, "Nie udało się zapisać zmian treningu."));
    return { success: false, error: "Nie udało się zapisać zmian treningu. Spróbuj ponownie." };
  }
}

/**
 * 3. Pobiera dane pojedynczej jednostki, kadrę oraz status ocen i ankiet RPE
 */
export async function getTrainingEvaluationDataAction(trainingId: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Brak autoryzacji." };
    }

    const { data: training, error: trErr } = await supabase
      .from("trainings")
      .select(`
        id,
        club_id,
        date,
        start_time,
        end_time,
        location,
        topic,
        status,
        evaluation_status,
        team_id,
        lead_coach_id,
        survey_enabled,
        teams ( id, name )
      `)
      .eq("id", trainingId)
      .single();

    if (trErr || !training) {
      return { success: false, error: "Nie znaleziono jednostki lub brak do niej uprawnień." };
    }

    const [coachProfileRes, playersRes, evalsRes, surveysRes, reviewersRes, viewerProfileRes] = await Promise.all([
      training.lead_coach_id
        ? supabaseAdmin
            .from("profiles")
            .select("full_name")
            .eq("id", training.lead_coach_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from("players")
        .select("id, first_name, last_name, jersey_number, avatar_url, parent_name, parent_phone, phone")
        .eq("current_team_id", training.team_id)
        .eq("is_active", true)
        .order("jersey_number", { ascending: true, nullsFirst: false }),
      supabase
        .from("evaluations")
        .select("player_id, score, is_present, absence_reason, comment, is_guest")
        .eq("training_id", trainingId),
      supabaseAdmin
        .from("post_training_surveys")
        .select(`
          id,
          token,
          is_completed,
          fatigue,
          satisfaction,
          feedback_note,
          expires_at,
          player_id,
          players ( first_name, last_name, jersey_number )
        `)
        .eq("training_id", trainingId),
      supabaseAdmin
        .from("training_reviewers")
        .select("reviewer_id, completed_at")
        .eq("training_id", trainingId)
        .eq("club_id", training.club_id),
      supabaseAdmin
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    if (playersRes.error) throw playersRes.error;
    if (evalsRes.error) throw evalsRes.error;

    let leadCoachName = "Trener prowadzący";
    if (coachProfileRes.data?.full_name) {
      leadCoachName = coachProfileRes.data.full_name;
    }

    const isCoordinator = viewerProfileRes.data?.role === "coordinator";
    const isOwner = !isCoordinator && (!training.lead_coach_id || training.lead_coach_id === user.id);
    if (!(await canAccessTraining(user.id, {
      club_id: training.club_id,
      team_id: training.team_id,
      lead_coach_id: training.lead_coach_id,
    }))) {
      return { success: false, error: "Brak uprawnień do jednostki treningowej." };
    }
    const teamObj = Array.isArray(training.teams) ? training.teams[0] : training.teams;
    const currentPlayerIds = (playersRes.data || []).map((player) => player.id);
    let previousInjuries: Record<string, InjuryKind> = {};

    if (currentPlayerIds.length > 0) {
      const { data: previousTraining, error: previousTrainingError } = await supabaseAdmin
        .from("trainings")
        .select("id")
        .eq("club_id", training.club_id)
        .eq("team_id", training.team_id)
        .eq("status", "completed")
        .or(
          `date.lt.${training.date},and(date.eq.${training.date},start_time.lt.${training.start_time})`
        )
        .order("date", { ascending: false })
        .order("start_time", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (previousTrainingError) throw previousTrainingError;

      if (previousTraining) {
        const { data: previousEvaluations, error: previousEvaluationsError } = await supabaseAdmin
          .from("evaluations")
          .select("player_id, comment")
          .eq("training_id", previousTraining.id)
          .eq("club_id", training.club_id)
          .eq("is_present", false)
          .eq("absence_reason", "injury")
          .in("player_id", currentPlayerIds);

        if (previousEvaluationsError) throw previousEvaluationsError;

        previousInjuries = (previousEvaluations || []).reduce<Record<string, InjuryKind>>(
          (injuries, evaluation) => {
            const injury = getInjuryKindFromComment(evaluation.comment);
            if (injury) injuries[evaluation.player_id] = injury;
            return injuries;
          },
          {}
        );
      }
    }

    const guestEvaluations = (evalsRes.data || []).filter((e: TrainingEvaluationRow) => e.is_guest);
    const guestPlayerIds = Array.from(new Set(guestEvaluations.map((e: TrainingEvaluationRow) => e.player_id)));

    let guestPlayers: EvaluationPlayer[] = [];
    if (guestPlayerIds.length > 0) {
      const { data: guests } = await supabase
        .from("players")
        .select("id, first_name, last_name, jersey_number, avatar_url, parent_name, parent_phone, phone")
        .in("id", guestPlayerIds);

      if (guests) {
        guestPlayers = guests.map((g: {
          id: string;
          first_name: string;
          last_name: string;
          jersey_number: number | null;
          avatar_url: string | null;
          parent_name: string | null;
          parent_phone: string | null;
          phone: string | null;
        }) => ({
          id: g.id,
          firstName: g.first_name,
          lastName: g.last_name,
          jerseyNumber: g.jersey_number || 0,
          role: "Zawodnik",
          avatarUrl: g.avatar_url || null,
          parentName: g.parent_name || null,
          parentPhone: g.parent_phone || null,
          phone: g.phone || null,
          isGuest: true,
        }));
      }
    }

    const regularPlayers: EvaluationPlayer[] = (playersRes.data || []).map((p: {
      id: string;
      first_name: string;
      last_name: string;
      jersey_number: number | null;
      avatar_url: string | null;
      parent_name: string | null;
      parent_phone: string | null;
      phone: string | null;
    }) => ({
      id: p.id,
      firstName: p.first_name,
      lastName: p.last_name,
      jerseyNumber: p.jersey_number || 0,
      role: "Zawodnik",
      avatarUrl: p.avatar_url || null,
      parentName: p.parent_name || null,
      parentPhone: p.parent_phone || null,
      phone: p.phone || null,
      isGuest: false,
    }));

    const regularIds = new Set(regularPlayers.map((p) => p.id));
    const squad = [
      ...regularPlayers,
      ...guestPlayers.filter((g) => !regularIds.has(g.id)),
    ];

    const trainingReviewers = reviewersRes.data || [];
    const userReviewer = trainingReviewers.find((r) => r.reviewer_id === user.id);
    const hasCompletedReviewer = trainingReviewers.some((r) => Boolean(r.completed_at));
    const canReview = await canReviewTraining(user.id, {
      club_id: training.club_id,
      team_id: training.team_id,
      lead_coach_id: training.lead_coach_id,
      status: training.status,
    });
    const canCompare =
      training.evaluation_status === "completed" &&
      hasCompletedReviewer &&
      (!userReviewer || Boolean(userReviewer.completed_at));

    const hidePrimaryScoresForBlindReview =
      !isOwner &&
      viewerProfileRes.data?.role === "coach" &&
      !userReviewer?.completed_at;

    const initialMarks: Record<string, Mark> = {};
    const initialNotes: Record<string, string> = {};
    (evalsRes.data || []).forEach((row: TrainingEvaluationRow) => {
      const note = hidePrimaryScoresForBlindReview ? "" : getEvaluationNote(row.comment);
      if (note) initialNotes[row.player_id] = note;
      if (!row.is_present && row.absence_reason) {
        initialMarks[row.player_id] = {
          type: "absence",
          reason: row.absence_reason,
          injury: getInjuryKindFromComment(row.comment) ?? undefined,
        };
      } else if (row.score && !hidePrimaryScoresForBlindReview) {
        initialMarks[row.player_id] = {
          type: "score",
          score: row.score,
        };
      }
    });

    let surveySummary: SurveySummary | null = null;
    const surveyRows = surveysRes.data || [];
    const isSurveyEnabled = Boolean(training.survey_enabled) || surveyRows.length > 0;

    if (surveyRows.length > 0) {
      const firstExpiresAt = surveyRows[0]?.expires_at || null;
      const isExpired = firstExpiresAt ? new Date(firstExpiresAt).getTime() <= Date.now() : false;
      const completedList = surveyRows.filter((s: SurveyRow) => s.is_completed);
      const totalCount = surveyRows.length;
      const completedCount = completedList.length;

      const fatigueValues = completedList
        .map((cur: SurveyRow) => cur.fatigue)
        .filter((v): v is number => v != null);
      const avgFatigue = fatigueValues.length > 0
        ? Number((fatigueValues.reduce((acc, cur) => acc + cur, 0) / fatigueValues.length).toFixed(1))
        : null;

      const satisfactionValues = completedList
        .map((cur: SurveyRow) => cur.satisfaction)
        .filter((v): v is number => v != null);
      const avgSatisfaction = satisfactionValues.length > 0
        ? Number((satisfactionValues.reduce((acc, cur) => acc + cur, 0) / satisfactionValues.length).toFixed(1))
        : null;

      const notes = completedList
        .filter((s: SurveyRow) => Boolean(s.feedback_note))
        .map((s: SurveyRow) => {
          const p = Array.isArray(s.players) ? s.players[0] : s.players;
          return {
            playerName: p ? `${p.first_name} ${p.last_name}` : "Zawodnik",
            jerseyNumber: p?.jersey_number ?? null,
            fatigue: s.fatigue || 0,
            satisfaction: s.satisfaction || 0,
            feedbackNote: s.feedback_note ?? "",
          };
        });

      surveySummary = {
        isExpired,
        expiresAt: firstExpiresAt,
        totalSurveys: totalCount,
        completedSurveys: completedCount,
        responseRate: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
        avgFatigue,
        avgSatisfaction,
        notes,
      };
    }

    return {
      success: true,
      training: {
        id: training.id,
        teamName: teamObj?.name || "Drużyna",
        date: training.date,
        startTime: training.start_time?.slice(0, 5) || "17:30",
        endTime: training.end_time?.slice(0, 5) || "18:45",
        place: training.location || "Boisko główne",
        topic: training.topic || undefined,
        status: training.status,
        surveyEnabled: isSurveyEnabled,
        isOwner,
        leadCoachName,
        canReview,
        canCompare,
      },
      squad,
      initialMarks,
      initialNotes,
      previousInjuries,
      surveySummary,
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udalo sie wykonac operacji.") };
  }
}

/**
 * 4. Zapisuje pojedynczą ocenę zawodnika w locie i aktualizuje status jednostki
 */
export async function savePlayerMarkAction(
  trainingId: string,
  playerId: string,
  mark: Mark,
  note = ""
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: tr } = await supabase
      .from("trainings")
      .select("club_id, team_id, lead_coach_id, status")
      .eq("id", trainingId)
      .single();

    if (!tr) return { success: false, error: "Nie znaleziono jednostki." };
    if (tr.status === "cancelled") {
      return { success: false, error: "Nie można oceniać odwołanego treningu." };
    }

    if (!(await canEditTrainingEvaluations(user.id, tr))) {
      return {
        success: false,
        error: (await isCoordinatorUser(user.id))
          ? COORDINATOR_READ_ONLY_EVALUATION_ERROR
          : "Nie możesz modyfikować ocen w jednostce innego trenera.",
      };
    }

    const [{ data: rosterPlayer, error: playerError }, { data: existingEvaluation, error: evaluationError }] =
      await Promise.all([
        supabaseAdmin
          .from("players")
          .select("id")
          .eq("id", playerId)
          .eq("club_id", tr.club_id)
          .eq("current_team_id", tr.team_id)
          .eq("is_active", true)
          .maybeSingle(),
        supabaseAdmin
          .from("evaluations")
          .select("player_id, club_id")
          .eq("training_id", trainingId)
          .eq("club_id", tr.club_id)
          .eq("player_id", playerId)
          .maybeSingle(),
      ]);

    if (playerError) throw playerError;
    if (evaluationError) throw evaluationError;
    if (!rosterPlayer && !existingEvaluation) {
      return { success: false, error: "Zawodnik nie należy do składu tej jednostki." };
    }

    const isPresent = mark.type === "score";
    const scoreVal = mark.type === "score" ? mark.score : null;
    const absenceReason = mark.type === "absence" ? mark.reason : null;
    if (typeof note !== "string") {
      return { success: false, error: "Notatka ma nieprawidłowy format." };
    }
    if (note.length > 2000) {
      return { success: false, error: "Notatka może mieć maksymalnie 2000 znaków." };
    }
    const commentVal = createEvaluationComment(mark, note);

    const { error } = await supabaseAdmin
      .from("evaluations")
      .upsert(
        {
          club_id: tr.club_id,
          training_id: trainingId,
          player_id: playerId,
          evaluator_id: user.id,
          is_present: isPresent,
          score: scoreVal,
          absence_reason: absenceReason,
          comment: commentVal,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "training_id,player_id" }
      );

    if (error) throw error;

    const [{ data: rosterPlayers, error: rosterError }, { data: trainingEvaluations, error: evaluationsError }] =
      await Promise.all([
        supabaseAdmin
          .from("players")
          .select("id")
          .eq("club_id", tr.club_id)
          .eq("current_team_id", tr.team_id)
          .eq("is_active", true),
        supabaseAdmin
          .from("evaluations")
          .select("player_id")
          .eq("training_id", trainingId)
          .eq("club_id", tr.club_id),
      ]);

    if (rosterError) throw rosterError;
    if (evaluationsError) throw evaluationsError;

    const expectedPlayerIds = new Set((rosterPlayers || []).map((player) => player.id));
    for (const evaluation of trainingEvaluations || []) {
      if (evaluation.player_id !== playerId) {
        expectedPlayerIds.add(evaluation.player_id);
      }
    }

    const evaluatedPlayerIds = new Set((trainingEvaluations || []).map((evaluation) => evaluation.player_id));
    const isFullyEvaluated =
      expectedPlayerIds.size > 0 &&
      [...expectedPlayerIds].every((expectedId) => evaluatedPlayerIds.has(expectedId));
    const nextStatus = isFullyEvaluated ? "completed" : "scheduled";
    const nextEvaluationStatus = isFullyEvaluated ? "completed" : "partial";

    const { error: statusError } = await supabaseAdmin
      .from("trainings")
      .update({
        status: nextStatus,
        evaluation_status: nextEvaluationStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", trainingId)
      .neq("status", "cancelled");
    if (statusError) throw statusError;

    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udalo sie wykonac operacji.") };
  }
}

/**
 * 5. Resetuje oceny jednostki treningowej
 */
export async function resetTrainingEvaluationsAction(trainingId: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: tr, error: trainingError } = await supabase
      .from("trainings")
      .select("club_id, team_id, lead_coach_id, status")
      .eq("id", trainingId)
      .single();

    if (trainingError) throw trainingError;
    if (!tr) return { success: false, error: "Nie znaleziono jednostki." };

    if (!(await canEditTrainingEvaluations(user.id, tr))) {
      return {
        success: false,
        error: (await isCoordinatorUser(user.id))
          ? COORDINATOR_READ_ONLY_EVALUATION_ERROR
          : "Brak uprawnień do resetowania ocen w tym treningu.",
      };
    }
    if (tr.status === "cancelled") {
      return { success: false, error: "Nie można resetować ocen odwołanego treningu." };
    }

    const { error } = await supabase
      .from("evaluations")
      .delete()
      .eq("training_id", trainingId);

    if (error) throw error;

    const { error: statusError } = await supabase
      .from("trainings")
      .update({
        status: "scheduled",
        evaluation_status: "unrated",
        updated_at: new Date().toISOString(),
      })
      .eq("id", trainingId)
      .neq("status", "cancelled");
    if (statusError) throw statusError;

    revalidatePath(`/trener/${trainingId}`);
    revalidatePath("/trener");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udalo sie wykonac operacji.") };
  }
}

/**
 * 6. Aktywuje ankietę RPE i zwraca link
 */
export async function enableTrainingSurveyAction(trainingId: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: training, error: trErr } = await supabaseAdmin
      .from("trainings")
      .select("id, club_id, team_id, lead_coach_id, survey_enabled, date")
      .eq("id", trainingId)
      .maybeSingle();

    if (trErr || !training) return { success: false, error: "Trening nie istnieje lub brak dostępu." };

    if (!(await canEditTrainingEvaluations(user.id, training))) {
      return {
        success: false,
        error: (await isCoordinatorUser(user.id))
          ? COORDINATOR_READ_ONLY_EVALUATION_ERROR
          : "Brak uprawnień do ankiety tej jednostki.",
      };
    }

    if (training.survey_enabled) {
      return { success: true, surveyUrls: await getPendingSurveyLinks(trainingId) };
    }

    const { data: presentEvals, error: evErr } = await supabaseAdmin
      .from("evaluations")
      .select("player_id")
      .eq("training_id", trainingId)
      .eq("club_id", training.club_id)
      .eq("is_present", true);

    if (evErr) throw evErr;

    const { data: existingSurveys, error: existingError } = await supabaseAdmin
      .from("post_training_surveys")
      .select("player_id")
      .eq("training_id", trainingId)
      .eq("club_id", training.club_id);
    if (existingError) throw existingError;

    const existingPlayerIds = new Set((existingSurveys || []).map((survey) => survey.player_id));
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    const missingPlayerIds = (presentEvals || [])
      .map((evaluation: { player_id: string }) => evaluation.player_id)
      .filter((playerId) => !existingPlayerIds.has(playerId));

    const surveyRows = await buildSurveyRows({
      clubId: training.club_id,
      trainingId,
      teamId: training.team_id,
      trainingDate: training.date,
      playerIds: missingPlayerIds,
      expiresAt: expiresAt.toISOString(),
    });

    if (surveyRows.length > 0) {
      const { error: insertError } = await supabaseAdmin
        .from("post_training_surveys")
        .insert(surveyRows);
      if (insertError) throw insertError;
    }

    const { error: updateErr } = await supabaseAdmin
      .from("trainings")
      .update({
        survey_enabled: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", trainingId);

    if (updateErr) throw updateErr;

    revalidatePath(`/trener/${trainingId}`);
    revalidatePath("/trener");

    return {
      success: true,
      surveyUrls: await getPendingSurveyLinks(trainingId),
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udalo sie wykonac operacji.") };
  }
}

/**
 * 7. Oblicza alerty dla zawodników wymagających uwagi
 */
export async function getCoachAlertsAction(): Promise<{
  success: boolean;
  alerts?: CoachAlertItem[];
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji" };
    const supabase = await createClient();
    const user = staff.user;

    const { data: coachTeams, error: ctError } = await supabase
      .from("team_coaches")
      .select("team_id")
      .eq("coach_id", user.id)
      .is("revoked_at", null);

    if (ctError) throw ctError;

    const teamIds = (coachTeams || []).map((ct: { team_id: string }) => ct.team_id);
    if (teamIds.length === 0) return { success: true, alerts: [] };

    const { data: players, error: pError } = await supabase
      .from("players")
      .select(`
        id,
        first_name,
        last_name,
        jersey_number,
        current_team_id,
        teams!current_team_id ( name )
      `)
      .in("current_team_id", teamIds)
      .eq("is_active", true);

    if (pError) throw pError;
    const playerList = players || [];
    if (playerList.length === 0) return { success: true, alerts: [] };

    const playerIds = playerList.map((p) => p.id);

    const { data: evaluations, error: eError } = await supabase
      .from("evaluations")
      .select(`
        id,
        player_id,
        is_present,
        score,
        absence_reason,
        created_at
      `)
      .in("player_id", playerIds)
      .order("created_at", { ascending: false });

    if (eError) throw eError;

    const { data: surveys, error: sError } = await supabase
      .from("post_training_surveys")
      .select(`
        id,
        player_id,
        survey_variant,
        fatigue,
        satisfaction,
        mood,
        created_at
      `)
      .in("player_id", playerIds)
      .eq("is_completed", true)
      .order("created_at", { ascending: false });

    if (sError) throw sError;

    const evMap = new Map<string, typeof evaluations>();
    (evaluations || []).forEach((ev) => {
      const arr = evMap.get(ev.player_id) || [];
      arr.push(ev);
      evMap.set(ev.player_id, arr);
    });

    const svMap = new Map<string, typeof surveys>();
    (surveys || []).forEach((sv) => {
      const arr = svMap.get(sv.player_id) || [];
      arr.push(sv);
      svMap.set(sv.player_id, arr);
    });

    const alerts: CoachAlertItem[] = [];

    for (const player of playerList) {
      const pEvaluations = evMap.get(player.id) || [];
      const pSurveys = svMap.get(player.id) || [];
      const teamData = Array.isArray(player.teams) ? player.teams[0] : player.teams;
      const teamName = teamData?.name || "Brak drużyny";
      const playerName = `${player.first_name} ${player.last_name}`;

      if (pEvaluations.length > 0) {
        const latestEv = pEvaluations[0];
        if (!latestEv.is_present && latestEv.absence_reason === "injury") {
          alerts.push({
            playerId: player.id,
            playerName,
            jerseyNumber: player.jersey_number,
            teamName,
            type: "injury",
            badgeText: "Kontuzja",
            description: "Ostatnia jednostka opuszczona z powodu urazu",
            severity: "danger",
          });
          continue;
        }
      }

      const scoredEvaluations = pEvaluations.filter((e) => e.is_present && e.score);
      if (scoredEvaluations.length >= 2) {
        const recentEvaluations = scoredEvaluations.slice(0, 3);
        const negativeCount = recentEvaluations.filter((e) => e.score === "-").length;
        const positiveCount = recentEvaluations.filter((e) => e.score === "+").length;
        if (negativeCount >= 2 && scoredEvaluations[0].score === "-") {
          alerts.push({
            playerId: player.id,
            playerName,
            jerseyNumber: player.jersey_number,
            teamName,
            type: "negative_streak",
            badgeText: `${negativeCount}x ocena '-'`,
            description: "Spadek formy względem własnej normy",
            severity: "danger",
          });
          continue;
        }
        if (positiveCount >= 2 && scoredEvaluations[0].score === "+") {
          alerts.push({
            playerId: player.id,
            playerName,
            jerseyNumber: player.jersey_number,
            teamName,
            type: "positive_streak",
            badgeText: `${positiveCount}x ocena '+'`,
            description: "Dobre występy odnotowane w ostatnich treningach — warto je docenić.",
            severity: "positive",
          });
        }
      }

      if (pSurveys.length > 0) {
        const latestSurvey = pSurveys[0];
        if (
          latestSurvey.survey_variant !== "kids_3" &&
          latestSurvey.fatigue != null &&
          latestSurvey.fatigue >= 5
        ) {
          alerts.push({
            playerId: player.id,
            playerName,
            jerseyNumber: player.jersey_number,
            teamName,
            type: "high_fatigue",
            badgeText: "Zmęczenie 5/5",
            description: "Zawodnik zadeklarował maksymalne obciążenie",
            severity: "warning",
          });
        }

        if (hasLowMoodInRecentSurveys(pSurveys)) {
          alerts.push({
            playerId: player.id,
            playerName,
            jerseyNumber: player.jersey_number,
            teamName,
            type: "low_mood",
            badgeText: "Słaby nastrój",
            description: "Warto porozmawiać z zawodnikiem — kilka ostatnich ankiet wskazuje na gorsze samopoczucie.",
            severity: "warning",
          });
        }
      }
    }

    return { success: true, alerts };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Błąd pobierania alertów") };
  }
}

/**
 * 8. Odwołuje jednostkę treningową
 */
export async function cancelTrainingAction(
  trainingId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji" };
    const supabase = await createClient();
    const user = staff.user;

    const { data: training, error: fetchError } = await supabase
      .from("trainings")
      .select("id, club_id, status, team_id, lead_coach_id, organizational_note")
      .eq("id", trainingId)
      .single();

    if (fetchError || !training) {
      return { success: false, error: "Jednostka treningowa nie istnieje" };
    }

    if (training.status === "completed") {
      return { success: false, error: "Nie można odwołać zrealizowanego i zamkniętego treningu" };
    }

    const isAuthorized = await canManageTraining(user.id, training);

    if (!isAuthorized) {
      return { success: false, error: "Brak uprawnień do odwołania tej jednostki" };
    }

    let updatedNote = training.organizational_note || "";
    if (reason?.trim()) {
      updatedNote = updatedNote
        ? `${updatedNote} | [ODWOŁANO]: ${reason.trim()}`
        : `[ODWOŁANO]: ${reason.trim()}`;
    }

    const { error: updateError } = await supabase
      .from("trainings")
      .update({
        status: "cancelled",
        organizational_note: updatedNote || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", trainingId);

    if (updateError) throw updateError;

    revalidatePath("/trener");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Błąd podczas odwoływania treningu") };
  }
}

/**
 * 9. Wyszukiwanie zawodników z innych roczników tego samego klubu
 */
export async function searchClubPlayersForGuestAction(
  trainingId: string,
  query: string
): Promise<{
  success: boolean;
  candidates?: GuestCandidatePlayer[];
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji" };
    const supabase = await createClient();
    const user = staff.user;

    const { data: training, error: tError } = await supabase
      .from("trainings")
      .select("id, club_id, team_id, lead_coach_id")
      .eq("id", trainingId)
      .single();

    if (tError || !training) {
      return { success: false, error: "Jednostka treningowa nie istnieje" };
    }

    if (!(await canAccessTraining(user.id, training))) {
      return { success: false, error: "Brak uprawnień do jednostki treningowej" };
    }

    let targetClubId = training.club_id;
    if (!targetClubId) {
      const { data: teamData } = await supabase
        .from("teams")
        .select("club_id")
        .eq("id", training.team_id)
        .single();
      targetClubId = teamData?.club_id;
    }

    // 1. Wykluczamy stałych zawodników drużyny tego treningu
    const { data: teamPlayers } = await supabase
      .from("players")
      .select("id")
      .eq("current_team_id", training.team_id);

    const teamPlayerIds = (teamPlayers || []).map((p: { id: string }) => p.id);

    // 2. Wykluczamy zawodników już zapisanych w ocenach jednostki (np. dodani wcześniej goście)
    const { data: existingEvaluations } = await supabase
      .from("evaluations")
      .select("player_id")
      .eq("training_id", trainingId);

    const evaluatedPlayerIds = (existingEvaluations || []).map((e: { player_id: string }) => e.player_id);

    const excludedIds = Array.from(new Set([...teamPlayerIds, ...evaluatedPlayerIds]));

    let dbQuery = supabase
      .from("players")
      .select(`
        id,
        first_name,
        last_name,
        jersey_number,
        avatar_url,
        current_team_id,
        teams!current_team_id (
          name,
          age_group
        )
      `)
      .eq("is_active", true)
      .neq("current_team_id", training.team_id)
      .limit(60);

    if (targetClubId) {
      dbQuery = dbQuery.eq("club_id", targetClubId);
    }

    if (excludedIds.length > 0) {
      dbQuery = dbQuery.not("id", "in", `(${excludedIds.join(",")})`);
    }

    const safeQuery = escapeLikeTerm(query);
    if (safeQuery.length > 0) {
      dbQuery = dbQuery.or(
        `first_name.ilike.%${safeQuery}%,last_name.ilike.%${safeQuery}%`
      );
    }

    const { data: players, error: pError } = await dbQuery;
    if (pError) throw pError;

    const candidates: GuestCandidatePlayer[] = (players || []).map((p: {
      id: string;
      first_name: string;
      last_name: string;
      jersey_number: number | null;
      avatar_url: string | null;
      teams: Relation<{ name: string; age_group: string | null }>;
    }) => {
      const team = Array.isArray(p.teams) ? p.teams[0] : p.teams;
      return {
        id: p.id,
        firstName: p.first_name,
        lastName: p.last_name,
        jerseyNumber: p.jersey_number,
        avatarUrl: p.avatar_url,
        teamName: team?.name || "Brak zespołu",
        ageGroup: team?.age_group || null,
      };
    });

    return { success: true, candidates };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Błąd wyszukiwania zawodników") };
  }
}

/**
 * 10. Dodanie rekordu gościa do jednostki w tabeli evaluations
 */
export async function addGuestPlayerToTrainingAction(
  trainingId: string,
  playerId: string
): Promise<{
  success: boolean;
  evaluationId?: string;
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji" };
    const supabase = await createClient();
    const user = staff.user;

    const { data: training, error: tError } = await supabase
      .from("trainings")
      .select("id, club_id, team_id, lead_coach_id, status, survey_enabled, date")
      .eq("id", trainingId)
      .single();

    if (tError || !training) return { success: false, error: "Jednostka nie istnieje" };
    if (!(await canEditTrainingEvaluations(user.id, training))) {
      return {
        success: false,
        error:
          staff.profile.role === "coordinator"
            ? COORDINATOR_READ_ONLY_EVALUATION_ERROR
            : "Brak uprawnień do jednostki treningowej.",
      };
    }
    if (training.status === "cancelled") {
      return { success: false, error: "Nie można dodać zawodnika do odwołanego treningu" };
    }

    // Blokada dodania, jeśli gracz jest już w evaluations (zapobiega duplikatom)
    const { data: existingEval } = await supabase
      .from("evaluations")
      .select("id")
      .eq("training_id", trainingId)
      .eq("player_id", playerId)
      .maybeSingle();

    if (existingEval) {
      return { success: false, error: "Ten zawodnik jest już dopisany do tej jednostki" };
    }

    // Blokada dodania, jeśli to stały zawodnik tej samej drużyny
    const { data: playerInfo } = await supabaseAdmin
      .from("players")
      .select("current_team_id, club_id")
      .eq("id", playerId)
      .single();

    if (!playerInfo || playerInfo.club_id !== training.club_id) {
      return { success: false, error: "Zawodnik nie należy do klubu tej jednostki." };
    }
    if (playerInfo?.current_team_id === training.team_id) {
      return { success: false, error: "Ten zawodnik jest już w składzie tej drużyny" };
    }

    let targetClubId = training.club_id;
    if (!targetClubId) {
      const { data: teamData } = await supabase
        .from("teams")
        .select("club_id")
        .eq("id", training.team_id)
        .single();
      targetClubId = teamData?.club_id;
    }

    const { data: evaluation, error: insertError } = await supabase
      .from("evaluations")
      .insert({
        training_id: trainingId,
        player_id: playerId,
        club_id: targetClubId,
        evaluator_id: user.id,
        is_present: true,
        is_guest: true,
        score: null,
        absence_reason: null,
      })
      .select("id")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return { success: false, error: "Ten zawodnik jest już na liście tej jednostki" };
      }
      throw insertError;
    }

    if (training.survey_enabled && targetClubId) {
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      const guestSurveyRows = await buildSurveyRows({
        clubId: targetClubId,
        trainingId,
        teamId: training.team_id,
        trainingDate: training.date,
        playerIds: [playerId],
        expiresAt: expiresAt.toISOString(),
      });

      if (guestSurveyRows.length > 0) {
        await supabaseAdmin
          .from("post_training_surveys")
          .upsert(guestSurveyRows, { onConflict: "training_id,player_id" });
      }
    }

    revalidatePath(`/trener/${trainingId}`);
    revalidatePath("/trener");

    return { success: true, evaluationId: evaluation.id };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Błąd dodawania gościa") };
  }
}
