'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase-server';
import { hasLowMoodInRecentSurveys } from '@/lib/wellbeing';
import { buildEvaluationComparison } from '@/lib/review-comparison';

export async function createCoordinatorTeamAction(payload: { name: string; ageGroup: string }) {
  try {
    if (
      !payload ||
      typeof payload.name !== 'string' ||
      typeof payload.ageGroup !== 'string' ||
      !payload.name.trim() ||
      !payload.ageGroup.trim()
    ) {
      return { success: false, error: 'Podaj nazwę drużyny i rocznik.' };
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: 'Zaloguj się, aby zapisać drużynę.' };
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('club_id, role, is_active')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      return { success: false, error: profileError.message };
    }

    if (
      !profile ||
      profile.is_active === false ||
      (profile.role !== 'club_admin' && profile.role !== 'master_admin') ||
      !profile.club_id
    ) {
      return { success: false, error: 'Brak uprawnień administratora klubu.' };
    }

    const { data: currentSeason, error: seasonError } = await supabase
      .from('seasons')
      .select('id')
      .eq('club_id', profile.club_id)
      .eq('is_current', true)
      .maybeSingle();

    if (seasonError) {
      return { success: false, error: seasonError.message };
    }

    const { data, error } = await supabase
      .from('teams')
      .insert({
        club_id: profile.club_id,
        season_id: currentSeason?.id || null,
        name: payload.name.trim(),
        age_group: payload.ageGroup.trim(),
        is_active: true,
      })
      .select('id')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/koordynator');
    return { success: true, teamId: data.id };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Nieznany błąd zapisu.',
    };
  }
}

type CoordinatorTrainingSummary = {
  id: string;
  date: string;
  topic: string | null;
  status: string;
  coachName: string;
  evaluatedCount: number;
  expectedCount: number;
  completionRate: number | null;
  attendanceRate: number | null;
  scores: { plus: number; zero: number; minus: number };
};

type CoordinatorPlayerSummary = {
  id: string;
  name: string;
  jerseyNumber: number | null;
  evaluationCount: number;
  attendanceRate: number | null;
  recentScores: string[];
};

type CoachProcessSummary = {
  name: string;
  completedTrainings: number;
  evaluatedPlayers: number;
  expectedEvaluations: number;
  completionRate: number | null;
};

export type CoordinatorDashboardFilters = {
  startDate?: string;
  endDate?: string;
  teamId?: string;
  playerId?: string;
  coachId?: string;
  attendance?: 'present' | 'absent';
  absenceReasons?: Array<'injury' | 'sick' | 'excused' | 'unexcused'>;
  score?: '+' | '0' | '-';
};

type CoordinatorReviewSummaryRow = {
  trainingId: string;
  date: string;
  teamName: string;
  trainingType: string | null;
  primaryCoachId: string;
  reviewerId: string;
  primaryCoachName: string;
  reviewerName: string;
  agreementPercent: number;
  majorDisagreements: number;
};

type CoordinatorCoachPairSummary = {
  primaryCoachName: string;
  reviewerName: string;
  averageAgreementPercent: number;
  reviewedUnits: number;
};

export async function getCoordinatorReviewSummaryAction(
  filters: CoordinatorDashboardFilters = {}
) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false as const, error: 'Zaloguj się, aby zobaczyć zgodność ocen.' };
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('club_id, role, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (
      !profile?.club_id ||
      profile.is_active === false ||
      !['coordinator', 'club_admin', 'master_admin'].includes(profile.role)
    ) {
      return { success: false as const, error: 'Brak uprawnień do podsumowania zgodności ocen.' };
    }

    const today = new Date().toISOString().slice(0, 10);
    if (filters.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(filters.startDate)) {
      return { success: false as const, error: 'Podaj poprawną datę początkową.' };
    }
    if (filters.endDate && !/^\d{4}-\d{2}-\d{2}$/.test(filters.endDate)) {
      return { success: false as const, error: 'Podaj poprawną datę końcową.' };
    }
    const periodStart = filters.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const periodEnd = filters.endDate || today;
    if (periodStart > periodEnd) {
      return { success: false as const, error: 'Data końcowa nie może być wcześniejsza niż data początkowa.' };
    }

    if (filters.attendance === 'absent' || filters.absenceReasons?.length) {
      return { success: true as const, rows: [], coachPairs: [] };
    }

    const { data: clubTeams, error: teamsError } = await supabase
      .from('teams')
      .select('id')
      .eq('club_id', profile.club_id);
    if (teamsError) throw teamsError;
    let teamIds = (clubTeams || []).map((team) => team.id);

    if (profile.role === 'coordinator' && teamIds.length > 0) {
      const { data: assignments, error: assignmentsError } = await supabase
        .from('team_coaches')
        .select('team_id')
        .eq('club_id', profile.club_id)
        .eq('coach_id', user.id)
        .is('revoked_at', null);
      if (assignmentsError) throw assignmentsError;
      const assignedTeamIds = new Set((assignments || []).map((assignment) => assignment.team_id));
      teamIds = teamIds.filter((teamId) => assignedTeamIds.has(teamId));
    }
    if (filters.teamId) {
      teamIds = teamIds.filter((teamId) => teamId === filters.teamId);
    }
    if (teamIds.length === 0) {
      return { success: true as const, rows: [], coachPairs: [] };
    }

    let trainingsQuery = supabase
      .from('trainings')
      .select('id, team_id, date, training_type, lead_coach_id, teams(name)')
      .eq('club_id', profile.club_id)
      .in('team_id', teamIds)
      .eq('evaluation_status', 'completed')
      .gte('date', periodStart)
      .lte('date', periodEnd);
    if (filters.coachId) {
      trainingsQuery = trainingsQuery.eq('lead_coach_id', filters.coachId);
    }
    const { data: trainings, error: trainingsError } = await trainingsQuery
      .order('date', { ascending: false })
      .limit(2000);
    if (trainingsError) throw trainingsError;
    const trainingRows = trainings || [];
    if (trainingRows.length === 0) {
      return { success: true as const, rows: [], coachPairs: [] };
    }

    const trainingIds = trainingRows.map((training) => training.id);
    const { data: reviewerRows, error: reviewersError } = await supabase
      .from('training_reviewers')
      .select('training_id, reviewer_id, completed_at, created_at')
      .eq('club_id', profile.club_id)
      .in('training_id', trainingIds)
      .not('completed_at', 'is', null)
      .order('created_at', { ascending: true })
      .limit(5000);
    if (reviewersError) throw reviewersError;

    const completedReviewerByTraining = new Map<string, string>();
    for (const reviewer of reviewerRows || []) {
      if (!completedReviewerByTraining.has(reviewer.training_id)) {
        completedReviewerByTraining.set(reviewer.training_id, reviewer.reviewer_id);
      }
    }
    const eligibleTrainings = trainingRows.filter((training) =>
      completedReviewerByTraining.has(training.id)
    );
    if (eligibleTrainings.length === 0) {
      return { success: true as const, rows: [], coachPairs: [] };
    }

    const reviewerIds = [...new Set(
      eligibleTrainings
        .map((training) => completedReviewerByTraining.get(training.id))
        .filter((reviewerId): reviewerId is string => Boolean(reviewerId))
    )];
    const eligibleTrainingIds = eligibleTrainings.map((training) => training.id);
    const [primaryEvaluationsResult, reviewerEvaluationsResult] = await Promise.all([
      supabase
        .from('evaluations')
        .select('training_id, player_id, evaluator_id, score, comment, players!inner(first_name, last_name)')
        .eq('club_id', profile.club_id)
        .in('training_id', eligibleTrainingIds)
        .eq('is_present', true)
        .not('score', 'is', null)
        .limit(10000),
      supabase
        .from('evaluation_reviews')
        .select('training_id, reviewer_id, player_id, score, comment')
        .eq('club_id', profile.club_id)
        .in('training_id', eligibleTrainingIds)
        .in('reviewer_id', reviewerIds)
        .limit(10000),
    ]);
    if (primaryEvaluationsResult.error) throw primaryEvaluationsResult.error;
    if (reviewerEvaluationsResult.error) throw reviewerEvaluationsResult.error;

    const primaryByTraining = new Map<string, NonNullable<typeof primaryEvaluationsResult.data>>();
    for (const evaluation of primaryEvaluationsResult.data || []) {
      const current = primaryByTraining.get(evaluation.training_id) || [];
      current.push(evaluation);
      primaryByTraining.set(evaluation.training_id, current);
    }
    const reviewerByTrainingAndCoach = new Map<string, NonNullable<typeof reviewerEvaluationsResult.data>>();
    for (const evaluation of reviewerEvaluationsResult.data || []) {
      const key = `${evaluation.training_id}:${evaluation.reviewer_id}`;
      const current = reviewerByTrainingAndCoach.get(key) || [];
      current.push(evaluation);
      reviewerByTrainingAndCoach.set(key, current);
    }

    const coachIds = [...new Set([
      ...eligibleTrainings.map((training) => training.lead_coach_id),
      ...reviewerIds,
      ...eligibleTrainings.flatMap((training) => (primaryByTraining.get(training.id) || [])
        .map((evaluation) => evaluation.evaluator_id)),
    ].filter((coachId): coachId is string => Boolean(coachId)))];
    const { data: coachProfiles, error: coachesError } = coachIds.length > 0
      ? await supabase
          .from('profiles')
          .select('id, full_name')
          .eq('club_id', profile.club_id)
          .in('id', coachIds)
      : { data: [], error: null };
    if (coachesError) throw coachesError;
    const coachNames = new Map((coachProfiles || []).map((coach) => [coach.id, coach.full_name]));
    const rows: CoordinatorReviewSummaryRow[] = [];

    for (const training of eligibleTrainings) {
      const reviewerId = completedReviewerByTraining.get(training.id);
      if (!reviewerId) continue;
      const primaryEvaluations = primaryByTraining.get(training.id) || [];
      const primaryCoachId = training.lead_coach_id || primaryEvaluations[0]?.evaluator_id || '';
      const comparison = buildEvaluationComparison(
        training.id,
        primaryCoachId,
        reviewerId,
        coachNames.get(primaryCoachId) ?? null,
        coachNames.get(reviewerId) ?? null,
        primaryEvaluations,
        reviewerByTrainingAndCoach.get(`${training.id}:${reviewerId}`) || []
      );
      const comparisonRows = comparison.rows.filter((row) =>
        (!filters.playerId || row.playerId === filters.playerId) &&
        (!filters.score || row.primaryScore === filters.score)
      );
      if (comparisonRows.length === 0) continue;
      const sameCount = comparisonRows.filter((row) => row.level === 'same').length;
      const team = Array.isArray(training.teams) ? training.teams[0] : training.teams;
      rows.push({
        trainingId: training.id,
        date: training.date,
        teamName: team?.name || 'Drużyna',
        trainingType: training.training_type,
        primaryCoachId,
        reviewerId,
        primaryCoachName: comparison.primaryCoach.name,
        reviewerName: comparison.reviewer.name,
        agreementPercent: Math.round((sameCount / comparisonRows.length) * 100),
        majorDisagreements: comparisonRows.filter((row) => row.level === 'major').length,
      });
    }

    const pairMap = new Map<string, { primaryCoachName: string; reviewerName: string; agreements: number[] }>();
    for (const row of rows) {
      const key = `${row.primaryCoachId}:${row.reviewerId}`;
      const pair = pairMap.get(key) || {
        primaryCoachName: row.primaryCoachName,
        reviewerName: row.reviewerName,
        agreements: [],
      };
      pair.agreements.push(row.agreementPercent);
      pairMap.set(key, pair);
    }
    const coachPairs: CoordinatorCoachPairSummary[] = [...pairMap.values()].map((pair) => ({
      primaryCoachName: pair.primaryCoachName,
      reviewerName: pair.reviewerName,
      averageAgreementPercent: Math.round(
        pair.agreements.reduce((total, agreement) => total + agreement, 0) / pair.agreements.length
      ),
      reviewedUnits: pair.agreements.length,
    }));

    return { success: true as const, rows, coachPairs };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : 'Nie udało się pobrać zgodności ocen.',
    };
  }
}

export async function getCoordinatorDashboardAction(filters: CoordinatorDashboardFilters = {}) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false as const, error: 'Zaloguj się, aby zobaczyć panel koordynatora.' };
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('club_id, role, is_active')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      return { success: false as const, error: profileError.message };
    }

    const permittedRoles = ['coordinator', 'club_admin', 'master_admin'];
    if (!profile || profile.is_active === false || !permittedRoles.includes(profile.role) || !profile.club_id) {
      return {
        success: false as const,
        error: 'To konto nie ma przypisanego klubu ani uprawnień do panelu koordynatora.',
      };
    }

    const { data: club, error: clubError } = await supabase
      .from('clubs')
      .select('name')
      .eq('id', profile.club_id)
      .maybeSingle();
    if (clubError) throw clubError;

    const [teamsResult, playersResult, coachesResult] = await Promise.all([
      supabase
        .from('teams')
        .select('id, name, age_group, is_active')
        .eq('club_id', profile.club_id)
        .order('name')
        .limit(2000),
      supabase
        .from('players')
        .select('id, first_name, last_name, jersey_number, current_team_id, is_active')
        .eq('club_id', profile.club_id)
        .limit(10000),
      supabase
        .from('profiles')
        .select('id, full_name')
        .eq('club_id', profile.club_id)
        .in('role', ['coach', 'coordinator'])
        .limit(2000),
    ]);

    if (teamsResult.error) throw teamsResult.error;
    if (playersResult.error) throw playersResult.error;
    if (coachesResult.error) throw coachesResult.error;

    let teams = teamsResult.data || [];
    const players = playersResult.data || [];
    let teamIds = teams.map((team) => team.id);

    const coachesById = new Map((coachesResult.data || []).map((coach) => [coach.id, coach.full_name || 'Trener']));
    const today = new Date().toISOString().slice(0, 10);
    if (filters.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(filters.startDate)) {
      return {
        success: false as const,
        fieldError: 'startDate' as const,
        error: 'Podaj poprawną datę początkową w formacie RRRR-MM-DD.',
      };
    }
    if (filters.endDate && !/^\d{4}-\d{2}-\d{2}$/.test(filters.endDate)) {
      return {
        success: false as const,
        fieldError: 'endDate' as const,
        error: 'Podaj poprawną datę końcową w formacie RRRR-MM-DD.',
      };
    }
    const cutoff = filters.startDate && /^\d{4}-\d{2}-\d{2}$/.test(filters.startDate)
      ? filters.startDate
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const endDate = filters.endDate && /^\d{4}-\d{2}-\d{2}$/.test(filters.endDate)
      ? filters.endDate
      : today;
    if (cutoff > endDate) {
      return {
        success: false as const,
        fieldError: 'endDate' as const,
        error: 'Data końcowa nie może być wcześniejsza niż data początkowa.',
      };
    }

    const [assignmentsResult, trainingsResult] = await Promise.all([
      teamIds.length > 0
        ? supabase
            .from('team_coaches')
            .select('team_id, coach_id, is_primary, revoked_at')
            .in('team_id', teamIds)
            .limit(5000)
        : Promise.resolve({ data: [], error: null }),
      teamIds.length > 0
        ? supabase
            .from('trainings')
            .select('id, team_id, date, topic, status, lead_coach_id')
            .in('team_id', teamIds)
            .gte('date', cutoff)
            .lte('date', endDate)
            .order('date', { ascending: false })
            .limit(2000)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (assignmentsResult.error) throw assignmentsResult.error;
    if (trainingsResult.error) throw trainingsResult.error;

    if (profile.role === 'coordinator') {
      const assignedTeamIds = new Set(
        (assignmentsResult.data || [])
          .filter((assignment) => assignment.coach_id === user.id && assignment.revoked_at === null)
          .map((assignment) => assignment.team_id)
      );
      teams = teams.filter((team) => assignedTeamIds.has(team.id));
      teamIds = teams.map((team) => team.id);
    }

    const scopedTeamIdSet = new Set(teamIds);
    const filterTeamOptions = teams.map((team) => ({ id: team.id, name: team.name }));
    const scopedCoachIds = new Set<string>();
    for (const assignment of assignmentsResult.data || []) {
      if (scopedTeamIdSet.has(assignment.team_id)) {
        scopedCoachIds.add(assignment.coach_id);
      }
    }
    for (const training of trainingsResult.data || []) {
      if (scopedTeamIdSet.has(training.team_id) && training.lead_coach_id) {
        scopedCoachIds.add(training.lead_coach_id);
      }
    }
    const filterCoachOptions = (coachesResult.data || [])
      .filter((coach) => profile.role !== 'coordinator' || scopedCoachIds.has(coach.id))
      .map((coach) => ({ id: coach.id, name: coach.full_name || 'Trener' }));

    if (filters.teamId) {
      teams = teams.filter((team) => team.id === filters.teamId);
      teamIds = teams.map((team) => team.id);
    }

    const teamIdSet = new Set(teamIds);
    const activePlayers = players.filter(
      (player) => player.current_team_id && teamIdSet.has(player.current_team_id) && player.is_active !== false
    );
    const trainings = (trainingsResult.data || []).filter((training) => teamIdSet.has(training.team_id));
    const trainingIds = trainings.map((training) => training.id);
    const [evaluationsResult, surveysResult] = await Promise.all([
      trainingIds.length > 0
        ? supabase
            .from('evaluations')
            .select('id, training_id, player_id, score, is_present, absence_reason')
            .in('training_id', trainingIds)
            .limit(10000)
        : Promise.resolve({ data: [], error: null }),
      trainingIds.length > 0
        ? supabase
            .from('post_training_surveys')
            .select('training_id, player_id, is_completed, fatigue, satisfaction, mood, enjoyment, belonging, survey_variant, created_at')
            .in('training_id', trainingIds)
            .eq('club_id', profile.club_id)
            .limit(10000)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (evaluationsResult.error) throw evaluationsResult.error;
    if (surveysResult.error) throw surveysResult.error;

    const evaluations = evaluationsResult.data || [];
    const surveys = surveysResult.data || [];

    const filteredEvaluations = evaluations.filter((evaluation) => {
      if (filters.playerId && evaluation.player_id !== filters.playerId) return false;
      if (filters.attendance === 'present' && !evaluation.is_present) return false;
      if (filters.attendance === 'absent' && evaluation.is_present) return false;
      if (filters.absenceReasons?.length && (
        evaluation.is_present ||
        !filters.absenceReasons.some((reason) => reason === evaluation.absence_reason)
      )) return false;
      if (filters.score && (
        !evaluation.is_present || evaluation.score !== filters.score
      )) return false;
      return true;
    });

    let selectedPlayerTeamIds: Set<string> | null = null;
    if (filters.playerId) {
      const playerTrainingIds = new Set(
        filteredEvaluations
          .filter((evaluation) => evaluation.player_id === filters.playerId)
          .map((evaluation) => evaluation.training_id)
      );
      selectedPlayerTeamIds = new Set(
        trainings
          .filter((training) => playerTrainingIds.has(training.id))
          .map((training) => training.team_id)
      );
      if (selectedPlayerTeamIds.size === 0) {
        const selectedPlayer = activePlayers.find((player) => player.id === filters.playerId);
        if (selectedPlayer?.current_team_id) {
          selectedPlayerTeamIds = new Set([selectedPlayer.current_team_id]);
        }
      }
    }

    const hasEvaluationFilters = Boolean(
      filters.attendance || filters.absenceReasons?.length || filters.score
    );
    const filteredEvaluationKeys = new Set(
      filteredEvaluations.map((evaluation) => `${evaluation.training_id}:${evaluation.player_id}`)
    );
    const filteredSurveys = surveys.filter((survey) =>
      (!filters.playerId || survey.player_id === filters.playerId) &&
      (!hasEvaluationFilters || filteredEvaluationKeys.has(`${survey.training_id}:${survey.player_id}`))
    );
    const rosterByTeam = new Map<string, typeof activePlayers>();
    for (const teamId of teamIds) {
      rosterByTeam.set(teamId, activePlayers.filter((player) => player.current_team_id === teamId));
    }

    const evaluationsByTraining = new Map<string, typeof filteredEvaluations>();
    for (const evaluation of filteredEvaluations) {
      const current = evaluationsByTraining.get(evaluation.training_id) || [];
      current.push(evaluation);
      evaluationsByTraining.set(evaluation.training_id, current);
    }

    const surveysByTraining = new Map<string, typeof filteredSurveys>();
    for (const survey of filteredSurveys) {
      const current = surveysByTraining.get(survey.training_id) || [];
      current.push(survey);
      surveysByTraining.set(survey.training_id, current);
    }

    const summaries = teams.map((team) => {
      const roster = rosterByTeam.get(team.id) || [];
      const filteredRoster = filters.playerId
        ? roster.filter((player) => player.id === filters.playerId)
        : roster;
      const rosterPlayerIds = new Set(filteredRoster.map((player) => player.id));
      const teamTrainings = trainings.filter((training) =>
        training.team_id === team.id &&
        (!selectedPlayerTeamIds || selectedPlayerTeamIds.has(team.id)) &&
        (!filters.coachId || training.lead_coach_id === filters.coachId)
      );
      const teamAssignments = (assignmentsResult.data || []).filter((assignment) => assignment.team_id === team.id);
      const teamSummaries: CoordinatorTrainingSummary[] = teamTrainings.map((training) => {
        const trainingEvaluations = (evaluationsByTraining.get(training.id) || [])
          .filter((evaluation) => rosterPlayerIds.has(evaluation.player_id));
        const presentCount = trainingEvaluations.filter((evaluation) => evaluation.is_present).length;
        const expectedCount = filteredRoster.length;
        const scoreCounts = {
          plus: trainingEvaluations.filter((evaluation) => evaluation.is_present && evaluation.score === '+').length,
          zero: trainingEvaluations.filter((evaluation) => evaluation.is_present && evaluation.score === '0').length,
          minus: trainingEvaluations.filter((evaluation) => evaluation.is_present && evaluation.score === '-').length,
        };
        const coachName = training.lead_coach_id
          ? coachesById.get(training.lead_coach_id) || 'Trener'
          : 'Nieprzypisany';

        return {
          id: training.id,
          date: training.date,
          topic: training.topic,
          status: training.status || 'scheduled',
          coachName,
          evaluatedCount: trainingEvaluations.length,
          expectedCount,
          completionRate: expectedCount > 0
            ? Math.min(100, Math.round((trainingEvaluations.length / expectedCount) * 100))
            : null,
          attendanceRate: trainingEvaluations.length > 0
            ? Math.round((presentCount / trainingEvaluations.length) * 100)
            : null,
          scores: scoreCounts,
        };
      });

      const completedTrainings = teamSummaries.filter((training) =>
        training.status === 'completed' &&
        (
          !filters.playerId ||
          filteredEvaluations.some((evaluation) =>
            evaluation.training_id === training.id &&
            evaluation.player_id === filters.playerId
          )
        )
      );
      const completedTrainingIds = new Set(completedTrainings.map((training) => training.id));
      const completedEvaluations = completedTrainings.flatMap((training) =>
        (evaluationsByTraining.get(training.id) || [])
          .filter((evaluation) => rosterPlayerIds.has(evaluation.player_id))
      );
      const presentEvaluations = completedEvaluations.filter((evaluation) => evaluation.is_present);
      const teamSurveys = filteredSurveys.filter((survey) => completedTrainingIds.has(survey.training_id));
      const completedSurveys = teamSurveys.filter((survey) => survey.is_completed);
      const expectedEvaluations = completedTrainings.length * filteredRoster.length;
      const completedSurveyRatings = completedSurveys.filter(
        (survey) => survey.fatigue != null || survey.satisfaction != null
      );
      const fatigueRatings = completedSurveyRatings.filter((survey) => survey.fatigue != null);
      const satisfactionRatings = completedSurveyRatings.filter((survey) => survey.satisfaction != null);
      const moodRatings = completedSurveys.filter((survey) => survey.mood != null);
      const enjoymentRatings = completedSurveys.filter((survey) => survey.enjoyment != null);
      const belongingRatings = completedSurveys.filter((survey) => survey.belonging != null);
      const sum = (values: Array<number | null>) =>
        values.reduce<number>((total, value) => total + (value ?? 0), 0);
      const average = (values: Array<number | null>) => {
        const present = values.filter((value): value is number => value != null);
        return present.length > 0
          ? Math.round((sum(present) / present.length) * 10) / 10
          : null;
      };
      const wellbeingTrend = completedTrainings
        .slice()
        .reverse()
        .map((training) => {
          const trainingSurveys = (surveysByTraining.get(training.id) || [])
            .filter((survey) => survey.is_completed && rosterPlayerIds.has(survey.player_id));
          return {
            trainingId: training.id,
            date: training.date,
            mood: average(trainingSurveys.map((survey) => survey.mood)),
            enjoyment: average(trainingSurveys.map((survey) => survey.enjoyment)),
            responses: trainingSurveys.length,
          };
        });
      const lowMoodPlayerIds = filteredRoster.filter((player) => {
        const recentSurveys = completedTrainings
          .flatMap((training) => (surveysByTraining.get(training.id) || [])
            .filter((survey) =>
              survey.player_id === player.id &&
              survey.is_completed
            )
            .map((survey) => ({ mood: survey.mood, createdAt: survey.created_at })))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return hasLowMoodInRecentSurveys(recentSurveys);
      }).map((player) => player.id);
      const lowMoodPlayersCount = lowMoodPlayerIds.length;
      const scoreTotals = {
        plus: completedEvaluations.filter((evaluation) => evaluation.is_present && evaluation.score === '+').length,
        zero: completedEvaluations.filter((evaluation) => evaluation.is_present && evaluation.score === '0').length,
        minus: completedEvaluations.filter((evaluation) => evaluation.is_present && evaluation.score === '-').length,
      };
      const absenceReasons = {
        injury: completedEvaluations.filter((evaluation) => !evaluation.is_present && evaluation.absence_reason === 'injury').length,
        sick: completedEvaluations.filter((evaluation) => !evaluation.is_present && evaluation.absence_reason === 'sick').length,
        excused: completedEvaluations.filter((evaluation) => !evaluation.is_present && evaluation.absence_reason === 'excused').length,
        unexcused: completedEvaluations.filter((evaluation) => !evaluation.is_present && evaluation.absence_reason === 'unexcused').length,
      };

      const teamPlayers: CoordinatorPlayerSummary[] = filteredRoster.map((player) => {
        const history = filteredEvaluations
          .filter((evaluation) => evaluation.player_id === player.id)
          .map((evaluation) => ({
            ...evaluation,
            date: trainings.find((training) => training.id === evaluation.training_id)?.date || '',
          }))
          .sort((a, b) => b.date.localeCompare(a.date));
        const presentHistory = history.filter((evaluation) => evaluation.is_present);

        return {
          id: player.id,
          name: `${player.first_name} ${player.last_name}`,
          jerseyNumber: player.jersey_number,
          evaluationCount: history.length,
          attendanceRate: history.length > 0
            ? Math.round((presentHistory.length / history.length) * 100)
            : null,
          recentScores: presentHistory.slice(0, 3).map((evaluation) => evaluation.score || '—'),
        };
      });

      const coachNames = [...new Set(teamAssignments.map((assignment) => coachesById.get(assignment.coach_id)).filter(Boolean))];
      const coachProcess: CoachProcessSummary[] = [...new Set(
        completedTrainings.map((training) => training.coachName)
      )].map((coachName) => {
        const coachTrainings = completedTrainings.filter((training) => training.coachName === coachName);
        const evaluatedPlayers = coachTrainings.reduce((total, training) => total + training.evaluatedCount, 0);
        const expected = coachTrainings.reduce((total, training) => total + training.expectedCount, 0);
        return {
          name: coachName,
          completedTrainings: coachTrainings.length,
          evaluatedPlayers,
          expectedEvaluations: expected,
          completionRate: expected > 0 ? Math.min(100, Math.round((evaluatedPlayers / expected) * 100)) : null,
        };
      });
      return {
        id: team.id,
        name: team.name,
        ageGroup: team.age_group,
        isActive: team.is_active,
        playersCount: filteredRoster.length,
        coaches: coachNames,
        coachProcess,
        trainings: teamSummaries.slice(0, 8),
        metrics: {
          completedTrainings: completedTrainings.length,
          completedTrainingEvaluations: completedEvaluations.length,
          presentEvaluationCount: presentEvaluations.length,
          expectedEvaluations,
          completionRate: expectedEvaluations > 0
            ? Math.min(100, Math.round((completedEvaluations.length / expectedEvaluations) * 100))
            : null,
          attendanceRate: completedEvaluations.length > 0
            ? Math.round((presentEvaluations.length / completedEvaluations.length) * 100)
            : null,
          surveyResponseRate: teamSurveys.length > 0
            ? Math.round((completedSurveys.length / teamSurveys.length) * 100)
            : null,
          surveyCompletedCount: completedSurveys.length,
          surveyIssuedCount: teamSurveys.length,
          averageFatigue: average(fatigueRatings.map((survey) => survey.fatigue)),
          averageSatisfaction: average(satisfactionRatings.map((survey) => survey.satisfaction)),
          averageMood: average(moodRatings.map((survey) => survey.mood)),
          averageEnjoyment: average(enjoymentRatings.map((survey) => survey.enjoyment)),
          averageBelonging: average(belongingRatings.map((survey) => survey.belonging)),
          wellbeingTrend,
          lowMoodPlayersCount,
          lowMoodPlayerIds,
          scoreTotals,
          absenceReasons,
        },
        scoreTrend: completedTrainings
          .slice(0, 8)
          .reverse()
          .map((training) => ({
            id: training.id,
            date: training.date,
            topic: training.topic,
            scores: training.scores,
          })),
        players: teamPlayers,
      };
    });

    const totalExpected = summaries.reduce((total, team) => total + team.metrics.expectedEvaluations, 0);
    const totalEvaluated = summaries.reduce((total, team) => total + team.metrics.completedTrainingEvaluations, 0);
    const totalPresent = summaries.reduce((total, team) => total + team.metrics.presentEvaluationCount, 0);

    return {
      success: true as const,
      clubName: club?.name || 'Klub',
      role: profile.role,
      periodStart: cutoff,
      periodEnd: endDate,
      scopeTeamCount: summaries.length,
      filterOptions: {
        teams: filterTeamOptions,
        players: activePlayers
          .map((player) => ({
            id: player.id,
            name: `${player.first_name} ${player.last_name}`,
          })),
        coaches: filterCoachOptions,
      },
      teams: summaries,
      metrics: {
        activeTeams: summaries.filter((team) => team.isActive).length,
        activePlayers: activePlayers.length,
        completedTrainings: summaries.reduce((total, team) => total + team.metrics.completedTrainings, 0),
        completionRate: totalExpected > 0 ? Math.min(100, Math.round((totalEvaluated / totalExpected) * 100)) : null,
        attendanceRate: totalEvaluated > 0 ? Math.round((totalPresent / totalEvaluated) * 100) : null,
        completedSurveys: summaries.reduce((total, team) => total + team.metrics.surveyCompletedCount, 0),
        surveyResponseRate: summaries.some((team) => team.metrics.surveyIssuedCount > 0)
          ? Math.round(
              summaries.reduce((total, team) => total + team.metrics.surveyCompletedCount, 0) /
              summaries.reduce((total, team) => total + team.metrics.surveyIssuedCount, 0) * 100
            )
          : null,
        teamsNeedingEvaluation: summaries.filter((team) =>
          team.metrics.expectedEvaluations > 0 && team.metrics.completionRate !== 100
        ).length,
      },
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : 'Nie udało się pobrać danych dashboardu.',
    };
  }
}

export async function getCoordinatorPlayerAction(
  playerId: string,
  filters: { startDate?: string; endDate?: string } = {}
) {
  try {
    if (!playerId) return { success: false as const, error: 'Nie podano zawodnika.' };

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false as const, error: 'Zaloguj się, aby zobaczyć profil zawodnika.' };

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('club_id, role, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile?.club_id || profile.is_active === false || !['coordinator', 'club_admin', 'master_admin'].includes(profile.role)) {
      return { success: false as const, error: 'Brak uprawnień do profilu zawodnika.' };
    }

    let scopedTeamIds: Set<string> | null = null;
    if (profile.role === 'coordinator') {
      const { data: assignments, error: assignmentsError } = await supabase
        .from('team_coaches')
        .select('team_id')
        .eq('coach_id', user.id)
        .eq('club_id', profile.club_id)
        .is('revoked_at', null);
      if (assignmentsError) throw assignmentsError;
      scopedTeamIds = new Set((assignments || []).map((assignment) => assignment.team_id));
    }

    const [playerResult, teamsResult] = await Promise.all([
      supabase
        .from('players')
        .select('id, first_name, last_name, jersey_number, current_team_id')
        .eq('id', playerId)
        .eq('club_id', profile.club_id)
        .maybeSingle(),
      supabase
        .from('teams')
        .select('id, name, age_group')
        .eq('club_id', profile.club_id),
    ]);
    if (playerResult.error) throw playerResult.error;
    if (teamsResult.error) throw teamsResult.error;
    if (!playerResult.data) return { success: false as const, error: 'Nie znaleziono zawodnika w Twoim klubie.' };
    if (scopedTeamIds && (!playerResult.data.current_team_id || !scopedTeamIds.has(playerResult.data.current_team_id))) {
      return { success: false as const, error: 'Zawodnik nie należy do Twojego zakresu odpowiedzialności.' };
    }

    let trainingsQuery = supabase
      .from('trainings')
      .select('id, team_id, date, topic, status, evaluations!inner(training_id, score, is_present, absence_reason)')
      .eq('club_id', profile.club_id)
      .eq('evaluations.player_id', playerId)
      .eq('evaluations.club_id', profile.club_id);
    if (filters.startDate) {
      trainingsQuery = trainingsQuery.gte('date', filters.startDate);
    }
    if (filters.endDate) {
      trainingsQuery = trainingsQuery.lte('date', filters.endDate);
    }
    const { data: trainingRows, error: trainingHistoryError } = await trainingsQuery
      .order('date', { ascending: false })
      .limit(200);
    if (trainingHistoryError) throw trainingHistoryError;

    const evaluationRows = (trainingRows || []).flatMap((training) => {
      const nestedEvaluations = Array.isArray(training.evaluations)
        ? training.evaluations
        : training.evaluations
          ? [training.evaluations]
          : [];
      return nestedEvaluations.map((evaluation) => ({ ...evaluation, trainings: training }));
    });
    const trainingIds = evaluationRows.map((evaluation) => evaluation.training_id);
    const surveysResult = trainingIds.length > 0
      ? await supabase
          .from('post_training_surveys')
          .select('training_id, is_completed, fatigue, satisfaction, mood, enjoyment, belonging, survey_variant')
          .eq('player_id', playerId)
          .eq('club_id', profile.club_id)
          .in('training_id', trainingIds)
      : { data: [], error: null };
    if (surveysResult.error) throw surveysResult.error;

    const teamNames = new Map((teamsResult.data || []).map((team) => [team.id, `${team.name} (${team.age_group})`]));
    const surveyByTraining = new Map((surveysResult.data || []).map((survey) => [survey.training_id, survey]));
    const history = evaluationRows.map((evaluation) => {
      const training = Array.isArray(evaluation.trainings) ? evaluation.trainings[0] : evaluation.trainings;
      const survey = surveyByTraining.get(evaluation.training_id);
      return {
        trainingId: evaluation.training_id,
        date: training?.date || '',
        topic: training?.topic || null,
        teamName: training ? teamNames.get(training.team_id) || 'Drużyna' : 'Drużyna',
        status: training?.status || '',
        score: evaluation.is_present ? evaluation.score : null,
        isPresent: evaluation.is_present,
        absenceReason: evaluation.absence_reason,
        surveyCompleted: Boolean(survey?.is_completed),
        fatigue: survey?.fatigue ?? null,
        satisfaction: survey?.satisfaction ?? null,
        mood: survey?.mood ?? null,
        enjoyment: survey?.enjoyment ?? null,
        belonging: survey?.belonging ?? null,
        surveyVariant: survey?.survey_variant ?? null,
      };
    }).filter((item) =>
      (!filters.startDate || item.date >= filters.startDate) &&
      (!filters.endDate || item.date <= filters.endDate)
    ).sort((a, b) => b.date.localeCompare(a.date));

    const presentCount = history.filter((item) => item.isPresent).length;
    const absentCount = history.filter((item) => !item.isPresent).length;
    const scoreCounts = {
      plus: history.filter((item) => item.isPresent && item.score === '+').length,
      zero: history.filter((item) => item.isPresent && item.score === '0').length,
      minus: history.filter((item) => item.isPresent && item.score === '-').length,
    };
    const absenceReasons = {
      injury: history.filter((item) => !item.isPresent && item.absenceReason === 'injury').length,
      sick: history.filter((item) => !item.isPresent && item.absenceReason === 'sick').length,
      excused: history.filter((item) => !item.isPresent && item.absenceReason === 'excused').length,
      unexcused: history.filter((item) => !item.isPresent && item.absenceReason === 'unexcused').length,
    };
    const scoreTotal = scoreCounts.plus + scoreCounts.zero + scoreCounts.minus;
    const surveyRatings = history.filter((item) => item.surveyCompleted);
    const fatigueRatings = surveyRatings.map((item) => item.fatigue).filter((value): value is number => value != null);
    const satisfactionRatings = surveyRatings.map((item) => item.satisfaction).filter((value): value is number => value != null);
    const moodRatings = surveyRatings.map((item) => item.mood).filter((value): value is number => value != null);
    const enjoymentRatings = surveyRatings.map((item) => item.enjoyment).filter((value): value is number => value != null);
    const belongingRatings = surveyRatings.map((item) => item.belonging).filter((value): value is number => value != null);
    const average = (values: number[]) =>
      values.length > 0 ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : null;
    const median = (values: number[]) => {
      if (values.length === 0) return null;
      const sorted = [...values].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 1
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2;
    };

    return {
      success: true as const,
      player: {
        id: playerResult.data.id,
        name: `${playerResult.data.first_name} ${playerResult.data.last_name}`,
        jerseyNumber: playerResult.data.jersey_number,
        teamName: playerResult.data.current_team_id
          ? teamNames.get(playerResult.data.current_team_id) || 'Brak przypisanej drużyny'
          : 'Brak przypisanej drużyny',
      },
      history,
      aggregates: {
        registeredTrainings: history.length,
        presentCount,
        absentCount,
        attendanceRate: history.length > 0 ? Math.round((presentCount / history.length) * 100) : null,
        scoreCounts,
        scoreShares: {
          plus: scoreTotal > 0 ? Math.round((scoreCounts.plus / scoreTotal) * 100) : null,
          zero: scoreTotal > 0 ? Math.round((scoreCounts.zero / scoreTotal) * 100) : null,
          minus: scoreTotal > 0 ? Math.round((scoreCounts.minus / scoreTotal) * 100) : null,
        },
        absenceReasons,
        fatigueAverage: average(fatigueRatings),
        fatigueMedian: median(fatigueRatings),
        satisfactionAverage: average(satisfactionRatings),
        satisfactionMedian: median(satisfactionRatings),
        moodAverage: average(moodRatings),
        enjoymentAverage: average(enjoymentRatings),
        belongingAverage: average(belongingRatings),
        wellbeingHistory: history
          .filter((item) => item.surveyCompleted)
          .slice()
          .reverse()
          .map((item) => ({
            trainingId: item.trainingId,
            date: item.date,
            mood: item.mood,
            enjoyment: item.enjoyment,
          })),
      },
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : 'Nie udało się pobrać profilu zawodnika.',
    };
  }
}

export async function getCoordinatorTrainingAction(trainingId: string) {
  try {
    if (!trainingId) return { success: false as const, error: 'Nie podano treningu.' };

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false as const, error: 'Zaloguj się, aby zobaczyć trening.' };

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('club_id, role, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile?.club_id || profile.is_active === false || !['coordinator', 'club_admin', 'master_admin'].includes(profile.role)) {
      return { success: false as const, error: 'Brak uprawnień do treningu.' };
    }

    let scopedTeamIds: Set<string> | null = null;
    if (profile.role === 'coordinator') {
      const { data: assignments, error: assignmentsError } = await supabase
        .from('team_coaches')
        .select('team_id')
        .eq('coach_id', user.id)
        .eq('club_id', profile.club_id)
        .is('revoked_at', null);
      if (assignmentsError) throw assignmentsError;
      scopedTeamIds = new Set((assignments || []).map((assignment) => assignment.team_id));
    }

    const { data: training, error: trainingError } = await supabase
      .from('trainings')
      .select('id, club_id, team_id, date, topic, status, lead_coach_id, teams(id, name, age_group)')
      .eq('id', trainingId)
      .eq('club_id', profile.club_id)
      .maybeSingle();
    if (trainingError) throw trainingError;
    if (!training) return { success: false as const, error: 'Nie znaleziono treningu w Twoim klubie.' };
    if (scopedTeamIds && !scopedTeamIds.has(training.team_id)) {
      return { success: false as const, error: 'Trening nie należy do Twojego zakresu odpowiedzialności.' };
    }

    const [playersResult, evaluationsResult, surveysResult, coachResult] = await Promise.all([
      supabase
        .from('players')
        .select('id, first_name, last_name, jersey_number, is_active')
        .eq('club_id', profile.club_id)
        .eq('current_team_id', training.team_id)
        .order('jersey_number', { ascending: true, nullsFirst: false }),
      supabase
        .from('evaluations')
        .select('id, player_id, score, is_present, absence_reason, comment, players!inner(id, first_name, last_name, jersey_number, is_active)')
        .eq('training_id', trainingId)
        .eq('club_id', profile.club_id),
      supabase
        .from('post_training_surveys')
        .select('player_id, is_completed, fatigue, satisfaction, mood, enjoyment, belonging, survey_variant')
        .eq('training_id', trainingId)
        .eq('club_id', profile.club_id),
      training.lead_coach_id
        ? supabase.from('profiles').select('full_name').eq('id', training.lead_coach_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (playersResult.error) throw playersResult.error;
    if (evaluationsResult.error) throw evaluationsResult.error;
    if (surveysResult.error) throw surveysResult.error;
    if (coachResult.error) throw coachResult.error;

    const evaluationByPlayer = new Map((evaluationsResult.data || []).map((evaluation) => [evaluation.player_id, evaluation]));
    const surveyByPlayer = new Map((surveysResult.data || []).map((survey) => [survey.player_id, survey]));
    const team = Array.isArray(training.teams) ? training.teams[0] : training.teams;
    const playersById = new Map(
      (playersResult.data || [])
        .filter((player) => player.is_active !== false)
        .map((player) => [player.id, player])
    );

    for (const evaluation of evaluationsResult.data || []) {
      const evaluatedPlayer = Array.isArray(evaluation.players) ? evaluation.players[0] : evaluation.players;
      if (evaluatedPlayer && evaluatedPlayer.is_active !== false) {
        playersById.set(evaluatedPlayer.id, evaluatedPlayer);
      }
    }

    const completedSurveys = (surveysResult.data || []).filter((survey) => survey.is_completed);
    const average = (values: Array<number | null>) => {
      const present = values.filter((value): value is number => value != null);
      return present.length > 0
        ? Math.round((present.reduce((total, value) => total + value, 0) / present.length) * 10) / 10
        : null;
    };

    return {
      success: true as const,
      training: {
        id: training.id,
        date: training.date,
        topic: training.topic,
        status: training.status,
        teamName: team?.name || 'Drużyna',
        ageGroup: team?.age_group || '',
        coachName: coachResult.data?.full_name || 'Nieprzypisany',
      },
      wellbeingAverage: {
        mood: average(completedSurveys.map((survey) => survey.mood)),
        enjoyment: average(completedSurveys.map((survey) => survey.enjoyment)),
        belonging: average(completedSurveys.map((survey) => survey.belonging)),
        responses: completedSurveys.length,
      },
      evaluations: [...playersById.values()].map((player) => {
        const evaluation = evaluationByPlayer.get(player.id);
        const survey = surveyByPlayer.get(player.id);
        return {
          playerId: player.id,
          evaluationId: evaluation?.id ?? null,
          playerName: `${player.first_name} ${player.last_name}`,
          jerseyNumber: player.jersey_number,
          isEvaluated: Boolean(evaluation),
          isPresent: evaluation?.is_present ?? null,
          score: evaluation?.score ?? null,
          absenceReason: evaluation?.absence_reason ?? null,
          comment: evaluation?.comment ?? null,
          surveyCompleted: Boolean(survey?.is_completed),
          fatigue: survey?.fatigue ?? null,
          satisfaction: survey?.satisfaction ?? null,
          mood: survey?.mood ?? null,
          enjoyment: survey?.enjoyment ?? null,
          belonging: survey?.belonging ?? null,
          surveyVariant: survey?.survey_variant ?? null,
        };
      }).sort((a, b) => (a.jerseyNumber ?? 999) - (b.jerseyNumber ?? 999)),
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : 'Nie udało się pobrać szczegółów treningu.',
    };
  }
}

export async function getCoordinatorEvaluationAction(evaluationId: string) {
  try {
    if (!evaluationId) return { success: false as const, error: 'Nie podano oceny.' };

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false as const, error: 'Zaloguj się, aby zobaczyć ocenę.' };

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('club_id, role, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile?.club_id || profile.is_active === false || !['coordinator', 'club_admin', 'master_admin'].includes(profile.role)) {
      return { success: false as const, error: 'Brak uprawnień do oceny.' };
    }

    let scopedTeamIds: Set<string> | null = null;
    if (profile.role === 'coordinator') {
      const { data: assignments, error: assignmentsError } = await supabase
        .from('team_coaches')
        .select('team_id')
        .eq('coach_id', user.id)
        .eq('club_id', profile.club_id)
        .is('revoked_at', null);
      if (assignmentsError) throw assignmentsError;
      scopedTeamIds = new Set((assignments || []).map((assignment) => assignment.team_id));
    }

    const { data: evaluation, error: evaluationError } = await supabase
      .from('evaluations')
      .select(`
        id,
        training_id,
        player_id,
        score,
        is_present,
        absence_reason,
        comment,
        trainings!inner(id, team_id, date, topic, status, club_id, teams(name, age_group)),
        players!inner(first_name, last_name, jersey_number)
      `)
      .eq('id', evaluationId)
      .eq('club_id', profile.club_id)
      .eq('trainings.club_id', profile.club_id)
      .maybeSingle();
    if (evaluationError) throw evaluationError;
    if (!evaluation) return { success: false as const, error: 'Nie znaleziono oceny w Twoim klubie.' };

    const training = Array.isArray(evaluation.trainings) ? evaluation.trainings[0] : evaluation.trainings;
    const team = Array.isArray(training?.teams) ? training.teams[0] : training?.teams;
    const player = Array.isArray(evaluation.players) ? evaluation.players[0] : evaluation.players;
    if (!training || !player) {
      return { success: false as const, error: 'Brakuje powiązanego treningu lub zawodnika dla tej oceny.' };
    }
    if (scopedTeamIds && !scopedTeamIds.has(training.team_id)) {
      return { success: false as const, error: 'Ocena nie należy do Twojego zakresu odpowiedzialności.' };
    }

    return {
      success: true as const,
      evaluation: {
        id: evaluation.id,
        trainingId: evaluation.training_id,
        playerId: evaluation.player_id,
        playerName: `${player.first_name} ${player.last_name}`,
        jerseyNumber: player.jersey_number,
        date: training.date,
        topic: training.topic,
        trainingStatus: training.status,
        teamName: team?.name || 'Drużyna',
        ageGroup: team?.age_group || '',
        isPresent: evaluation.is_present,
        score: evaluation.score,
        absenceReason: evaluation.absence_reason,
        comment: evaluation.comment,
      },
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : 'Nie udało się pobrać oceny.',
    };
  }
}
