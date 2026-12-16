'use server';

import { createClient } from '@/lib/supabase-server';
import { getErrorMessage } from '@/lib/error-message';
import { getActiveStaff } from '@/lib/access';

export interface CsvPlayerRecord {
  firstName: string;
  lastName: string;
  jerseyNumber?: number;
  birthYear?: number;
  primaryPosition?: string;
}

export interface CoachPlayerItem {
  id: string;
  firstName: string;
  lastName: string;
  jerseyNumber: number | null;
  avatarUrl: string | null;
  parentName: string | null;
  parentPhone: string | null;
  teamName: string;
  ageGroup: string | null;
}

export interface PlayerHistoryRecord {
  id: string;
  isPresent: boolean;
  score: string | null;
  absenceReason: string | null;
  note: string | null;
  date: string | null;
  topic: string | null;
  trainingType: string | null;
  fatigue: number | null;
  satisfaction: number | null;
  mood: number | null;
  enjoyment: number | null;
  belonging: number | null;
  surveyVariant: "kids_3" | "kids_5" | "standard" | null;
}

export interface PlayerAnalyticsData {
  player: CoachPlayerItem;
  history: PlayerHistoryRecord[];
  totalTrainings: number;
  attendedCount: number;
  attendancePct: number;
  ratingsBreakdown: { plus: number; zero: number; minus: number; total: number };
  ratingsPct: { plus: number; zero: number; minus: number };
  absencesBreakdown: { injury: number; illness: number; excused: number; unexcused: number };
  avgFatigue: string | null;
  avgSatisfaction: string | null;
  avgMood: string | null;
  avgEnjoyment: string | null;
  avgBelonging: string | null;
  surveyResponseCounts: {
    fatigue: number;
    satisfaction: number;
    mood: number;
    enjoyment: number;
    belonging: number;
  };
}

// 1. Pobieranie listy kadry (dla głównego i asystenta)
export async function getCoachRosterAction(): Promise<{
  success: boolean;
  roster?: CoachPlayerItem[];
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji" };
    const supabase = await createClient();
    const user = staff.user;

    // Pobieramy aktywne przypisania trenera (zarówno is_primary = true jak i false)
    const { data: coachTeams, error: ctError } = await supabase
      .from("team_coaches")
      .select("team_id")
      .eq("coach_id", user.id)
      .is("revoked_at", null);

    if (ctError) throw ctError;

    const teamIds = (coachTeams || []).map((ct: { team_id: string }) => ct.team_id);
    if (teamIds.length === 0) return { success: true, roster: [] };

    // Używamy właściwej kolumny current_team_id
    const { data: players, error: pError } = await supabase
      .from("players")
      .select(`
        id,
        first_name,
        last_name,
        jersey_number,
        avatar_url,
        parent_name,
        parent_phone,
        current_team_id,
        teams!current_team_id (
          name,
          age_group
        )
      `)
      .in("current_team_id", teamIds)
      .eq("is_active", true)
      .order("jersey_number", { ascending: true, nullsFirst: false });

    if (pError) throw pError;

    const roster: CoachPlayerItem[] = (players || []).map((p: {
      id: string;
      first_name: string;
      last_name: string;
      jersey_number: number | null;
      avatar_url: string | null;
      parent_name: string | null;
      parent_phone: string | null;
      teams: { name: string; age_group: string | null } | { name: string; age_group: string | null }[] | null;
    }) => {
      const team = Array.isArray(p.teams) ? p.teams[0] : p.teams;
      return {
        id: p.id,
        firstName: p.first_name,
        lastName: p.last_name,
        jerseyNumber: p.jersey_number,
        avatarUrl: p.avatar_url,
        parentName: p.parent_name,
        parentPhone: p.parent_phone,
        teamName: team?.name || "Brak drużyny",
        ageGroup: team?.age_group || null,
      };
    });

    return { success: true, roster };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Błąd pobierania kadry") };
  }
}

// 2. Pobieranie profilu analitycznego zawodnika
export async function getPlayerAnalyticsAction(playerId: string): Promise<{
  success: boolean;
  data?: PlayerAnalyticsData;
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Brak autoryzacji" };
    const supabase = await createClient();
    const user = staff.user;

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("club_id, role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.is_active === false) {
      return { success: false, error: "Brak aktywnego profilu użytkownika" };
    }

    const { data: player, error: pError } = await supabase
      .from("players")
      .select(`
        id,
        club_id,
        first_name,
        last_name,
        jersey_number,
        avatar_url,
        parent_name,
        parent_phone,
        current_team_id,
        teams!current_team_id (
          name,
          age_group
        )
      `)
      .eq("id", playerId)
      .single();

    if (pError || !player) return { success: false, error: "Nie znaleziono zawodnika" };

    if (player.club_id !== profile.club_id && profile.role !== "master_admin") {
      return { success: false, error: "Brak uprawnień do kartoteki tego zawodnika" };
    }

    if (!["master_admin", "club_admin", "coordinator", "coach"].includes(profile.role)) {
      return { success: false, error: "Brak uprawnień do kartoteki tego zawodnika" };
    }

    if (profile.role === "coach") {
      const { data: coachAssignment } = await supabase
        .from("team_coaches")
        .select("id")
        .eq("team_id", player.current_team_id)
        .eq("coach_id", user.id)
        .is("revoked_at", null)
        .maybeSingle();
      if (!coachAssignment) {
        return { success: false, error: "Brak uprawnień do kartoteki tego zawodnika" };
      }
    }

    // Pobranie ocen z tabeli evaluations
    const { data: evaluations, error: eError } = await supabase
      .from("evaluations")
      .select(`
        id,
        training_id,
        is_present,
        score,
        absence_reason,
        comment,
        created_at,
        trainings (
          id,
          date,
          topic,
          training_type,
          status
        )
      `)
      .eq("player_id", playerId)
      .order("created_at", { ascending: false });

    if (eError) throw eError;

    // Pobranie ankiet z tabeli post_training_surveys
    const { data: surveys, error: sError } = await supabase
      .from("post_training_surveys")
      .select("training_id, fatigue, satisfaction, mood, enjoyment, belonging, survey_variant")
      .eq("player_id", playerId)
      .eq("is_completed", true);

    if (sError) throw sError;

    // Połączenie ankiet z treningami w pamięci
    const surveyMap = new Map<
      string,
      {
        fatigue: number | null;
        satisfaction: number | null;
        mood: number | null;
        enjoyment: number | null;
        belonging: number | null;
        surveyVariant: "kids_3" | "kids_5" | "standard" | null;
      }
    >();
    (surveys || []).forEach(
      (s: {
        training_id: string;
        fatigue: number | null;
        satisfaction: number | null;
        mood: number | null;
        enjoyment: number | null;
        belonging: number | null;
        survey_variant: "kids_3" | "kids_5" | "standard" | null;
      }) => {
        surveyMap.set(s.training_id, {
          fatigue: s.fatigue,
          satisfaction: s.satisfaction,
          mood: s.mood,
          enjoyment: s.enjoyment,
          belonging: s.belonging,
          surveyVariant: s.survey_variant ?? null,
        });
      }
    );

    const rawList = evaluations || [];
    const history: PlayerHistoryRecord[] = rawList.map((r: {
      id: string;
      training_id: string;
      is_present: boolean;
      score: string | null;
      absence_reason: string | null;
      comment: string | null;
      trainings: {
        date: string;
        topic: string | null;
        training_type: string | null;
      } | {
        date: string;
        topic: string | null;
        training_type: string | null;
      }[] | null;
    }) => {
      const tr = Array.isArray(r.trainings) ? r.trainings[0] : r.trainings;
      const sv = surveyMap.get(r.training_id);
      return {
        id: r.id,
        isPresent: Boolean(r.is_present),
        score: r.score,
        absenceReason: r.absence_reason,
        note: r.comment?.includes("Notatka: ")
          ? r.comment.slice(r.comment.indexOf("Notatka: ") + "Notatka: ".length).trim()
          : null,
        date: tr?.date || null,
        topic: tr?.topic || null,
        trainingType: tr?.training_type || null,
        fatigue: sv?.fatigue ?? null,
        satisfaction: sv?.satisfaction ?? null,
        mood: sv?.mood ?? null,
        enjoyment: sv?.enjoyment ?? null,
        belonging: sv?.belonging ?? null,
        surveyVariant: sv?.surveyVariant ?? null,
      };
    });

    const totalTrainings = history.length;
    const attendedCount = history.filter((r) => r.isPresent).length;
    const attendancePct = totalTrainings > 0 ? Math.round((attendedCount / totalTrainings) * 100) : 0;

    const ratings = history.filter((r) => r.isPresent && r.score).map((r) => r.score);
    const countPlus = ratings.filter((s) => s === "+").length;
    const countZero = ratings.filter((s) => s === "0").length;
    const countMinus = ratings.filter((s) => s === "-").length;
    const ratedTotal = ratings.length;

    const absences = history.filter((r) => !r.isPresent);
    const countInjury = absences.filter((r) => r.absenceReason === "injury").length;
    const countIllness = absences.filter((r) => r.absenceReason === "illness").length;
    const countExcused = absences.filter((r) => r.absenceReason === "excused").length;
    const countUnexcused = absences.filter((r) => r.absenceReason === "unexcused").length;

    const getSurveyMetric = (values: Array<number | null>) => {
      const responses = values.filter((value): value is number => value != null);
      return {
        average: responses.length
          ? (responses.reduce((sum, value) => sum + value, 0) / responses.length).toFixed(1)
          : null,
        count: responses.length,
      };
    };
    const surveyMetrics = {
      fatigue: getSurveyMetric(history.map((record) => record.fatigue)),
      satisfaction: getSurveyMetric(history.map((record) => record.satisfaction)),
      mood: getSurveyMetric(history.map((record) => record.mood)),
      enjoyment: getSurveyMetric(history.map((record) => record.enjoyment)),
      belonging: getSurveyMetric(history.map((record) => record.belonging)),
    };

    const teamData = Array.isArray(player.teams) ? player.teams[0] : player.teams;

    return {
      success: true,
      data: {
        player: {
          id: player.id,
          firstName: player.first_name,
          lastName: player.last_name,
          jerseyNumber: player.jersey_number,
          avatarUrl: player.avatar_url,
          parentName: player.parent_name,
          parentPhone: player.parent_phone,
          teamName: teamData?.name || "Brak drużyny",
          ageGroup: teamData?.age_group || null,
        },
        history,
        totalTrainings,
        attendedCount,
        attendancePct,
        ratingsBreakdown: { plus: countPlus, zero: countZero, minus: countMinus, total: ratedTotal },
        ratingsPct: {
          plus: ratedTotal > 0 ? Math.round((countPlus / ratedTotal) * 100) : 0,
          zero: ratedTotal > 0 ? Math.round((countZero / ratedTotal) * 100) : 0,
          minus: ratedTotal > 0 ? Math.round((countMinus / ratedTotal) * 100) : 0,
        },
        absencesBreakdown: {
          injury: countInjury,
          illness: countIllness,
          excused: countExcused,
          unexcused: countUnexcused,
        },
        avgFatigue: surveyMetrics.fatigue.average,
        avgSatisfaction: surveyMetrics.satisfaction.average,
        avgMood: surveyMetrics.mood.average,
        avgEnjoyment: surveyMetrics.enjoyment.average,
        avgBelonging: surveyMetrics.belonging.average,
        surveyResponseCounts: {
          fatigue: surveyMetrics.fatigue.count,
          satisfaction: surveyMetrics.satisfaction.count,
          mood: surveyMetrics.mood.count,
          enjoyment: surveyMetrics.enjoyment.count,
          belonging: surveyMetrics.belonging.count,
        },
      },
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Błąd pobierania profilu") };
  }
}
