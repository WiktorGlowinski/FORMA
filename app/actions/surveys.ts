'use server';

import { randomUUID } from 'crypto';
import { createClient } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getErrorMessage } from '@/lib/error-message';
import { canAccessTraining as isAuthorizedSurveyCoach } from '@/lib/training-access';
import {
  resolveSurveyVariant,
  type SurveyVariant,
  type SurveyVariantMode,
} from '@/lib/survey-variant';

export interface PublicSurveyInfo {
  trainingDate: string;
  trainingTopic: string | null;
  playerName: string;
  surveyVariant: SurveyVariant;
  recipient: 'player' | 'parent';
}

export interface TrainingSurveyInfo {
  trainingId: string;
  date: string;
  topic: string | null;
  pendingPlayers: Array<{
    id: string;
    firstName: string;
    lastName: string;
    jerseyNumber: number | null;
    isGuest: boolean;
    surveyVariant: SurveyVariant;
    recipient: 'player' | 'parent';
  }>;
}

type SurveyPlayerJoin = {
  id: string;
  first_name: string;
  last_name: string;
  jersey_number: number | null;
};

type PendingSurveyRow = {
  player_id: string;
  is_completed: boolean;
  expires_at: string | null;
  survey_variant: SurveyVariant;
  recipient: 'player' | 'parent';
  players: SurveyPlayerJoin | SurveyPlayerJoin[];
};

export async function buildSurveyRows(params: {
  clubId: string;
  trainingId: string;
  teamId: string;
  trainingDate: string;
  playerIds: string[];
  expiresAt: string;
}) {
  const { clubId, trainingId, teamId, trainingDate, playerIds, expiresAt } = params;
  if (playerIds.length === 0) return [];

  const [{ data: team, error: teamError }, { data: players, error: playersError }] =
    await Promise.all([
      supabaseAdmin
        .from('teams')
        .select('survey_variant_mode')
        .eq('id', teamId)
        .eq('club_id', clubId)
        .maybeSingle(),
      supabaseAdmin
        .from('players')
        .select('id, birth_date, birth_year, preferred_survey_recipient')
        .in('id', playerIds)
        .eq('club_id', clubId),
    ]);

  if (teamError) throw teamError;
  if (playersError) throw playersError;

  const teamMode = ((team?.survey_variant_mode as SurveyVariantMode | undefined) ?? 'auto');
  const playerMap = new Map(
    (players || []).map((p) => [p.id, p])
  );

  return playerIds.map((pid) => {
    const player = playerMap.get(pid);
    const recipient: 'player' | 'parent' =
      player?.preferred_survey_recipient === 'parent' ? 'parent' : 'player';
    const surveyVariant = player
      ? resolveSurveyVariant({
          birthDate: player.birth_date ?? null,
          birthYear: player.birth_year,
          trainingDate,
          teamMode,
        })
      : teamMode === 'kids'
        ? 'kids_5'
        : 'standard';

    return {
      club_id: clubId,
      training_id: trainingId,
      player_id: pid,
      token: randomUUID(),
      recipient,
      survey_variant: surveyVariant,
      expires_at: expiresAt,
      is_completed: false,
    };
  });
}

/**
 * 1. Pobiera dane treningu i listę obecnych zawodników (w tym gości),
 *    automatycznie synchronizując brakujące rekordy w post_training_surveys.
 */
export async function getTrainingSurveySession(trainingId: string): Promise<{
  success: boolean;
  data?: TrainingSurveyInfo;
  isExpired?: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Brak autoryzacji.' };

    const { data: training, error: trErr } = await supabaseAdmin
      .from('trainings')
      .select('id, date, topic, survey_enabled, club_id, team_id, lead_coach_id')
      .eq('id', trainingId)
      .single();

    if (trErr || !training) {
      return { success: false, error: 'Nie znaleziono jednostki treningowej.' };
    }
    if (!(await isAuthorizedSurveyCoach(user.id, training))) {
      return { success: false, error: 'Brak uprawnień do ankiet tej jednostki.' };
    }

    // 1. Sprawdzenie terminu ważności ankiety dla tej jednostki
    const { data: anySurvey, error: anySurveyError } = await supabaseAdmin
      .from('post_training_surveys')
      .select('expires_at')
      .eq('training_id', trainingId)
      .limit(1)
      .maybeSingle();
    if (anySurveyError) throw anySurveyError;

    if (anySurvey?.expires_at && new Date(anySurvey.expires_at) < new Date()) {
      return {
        success: false,
        isExpired: true,
        error: 'Czas na przesłanie ankiety dla tego treningu upłynął (link wygasł).',
      };
    }

    // 2. Pobieramy obecności i flagi gości z evaluations
    const { data: evals, error: evalError } = await supabaseAdmin
      .from('evaluations')
      .select('player_id, is_guest, is_present, club_id')
      .eq('training_id', trainingId);
    if (evalError) throw evalError;

    const evalMap = new Map<string, { isGuest: boolean; isPresent: boolean }>();
    const presentPlayerIds = new Set<string>();

    (evals || []).forEach((e: {
      player_id: string;
      is_guest: boolean;
      is_present: boolean;
    }) => {
      evalMap.set(e.player_id, {
        isGuest: Boolean(e.is_guest),
        isPresent: Boolean(e.is_present),
      });
      if (e.is_present) {
        presentPlayerIds.add(e.player_id);
      }
    });

    // 3. Pobieramy istniejące ankiety dla tej jednostki
    const { data: existingSurveys, error: survErr } = await supabaseAdmin
      .from('post_training_surveys')
      .select(`
        player_id,
        is_completed,
        expires_at,
        players!inner ( id, first_name, last_name, jersey_number )
      `)
      .eq('training_id', trainingId);

    if (survErr) throw survErr;

    const existingSurveyPlayerIds = new Set((existingSurveys || []).map((s: { player_id: string }) => s.player_id));

    // 4. AUTO-HEALING: Jeśli gość lub zawodnik był obecny w evaluations, ale nie ma rekordu w ankietach
    const missingAttendeeIds = Array.from(presentPlayerIds).filter(
      (pid) => !existingSurveyPlayerIds.has(pid)
    );

    if (missingAttendeeIds.length > 0) {
      const defaultExpiresAt =
        anySurvey?.expires_at ||
        new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const newSurveyRows = await buildSurveyRows({
        clubId: training.club_id,
        trainingId,
        teamId: training.team_id,
        trainingDate: training.date,
        playerIds: missingAttendeeIds,
        expiresAt: defaultExpiresAt,
      });

      if (newSurveyRows.length > 0) {
        const { error: insertError } = await supabaseAdmin
          .from('post_training_surveys')
          .upsert(newSurveyRows, { onConflict: 'training_id,player_id' });
        if (insertError) throw insertError;
      }
    }

    // 5. Pobieramy aktualną listę nieukończonych ankiet dla obecnych zawodników
    const { data: freshSurveys, error: freshError } = await supabaseAdmin
      .from('post_training_surveys')
      .select(`
        player_id,
        is_completed,
        expires_at,
        survey_variant,
        recipient,
        players!inner ( id, first_name, last_name, jersey_number )
      `)
      .eq('training_id', trainingId)
      .eq('is_completed', false);
    if (freshError) throw freshError;

    const now = new Date();
    const activeSurveys = (freshSurveys || []).filter((s: PendingSurveyRow) => {
      // Wykluczamy ankiety wygasłe
      if (s.expires_at && new Date(s.expires_at) < now) return false;
      // Wykluczamy zawodników, którzy zostali oznaczeni jako nieobecni w evaluations
      const ev = evalMap.get(s.player_id);
      if (ev && !ev.isPresent) return false;
      return true;
    });

    const pendingPlayers = activeSurveys
      .map((s: PendingSurveyRow) => {
        const p = Array.isArray(s.players) ? s.players[0] : s.players;
        const isGuest = evalMap.get(p.id)?.isGuest ?? false;
        return {
          id: p.id,
          firstName: p.first_name,
          lastName: p.last_name,
          jerseyNumber: p.jersey_number ?? null,
          isGuest,
          surveyVariant: s.survey_variant ?? 'standard',
          recipient: s.recipient === 'parent' ? ('parent' as const) : ('player' as const),
        };
      })
      .sort((a, b) => {
        // Najpierw sortujemy po numerze, a w razie braku po nazwisku
        if (a.jerseyNumber !== null && b.jerseyNumber !== null) {
          return a.jerseyNumber - b.jerseyNumber;
        }
        if (a.jerseyNumber !== null) return -1;
        if (b.jerseyNumber !== null) return 1;
        return a.lastName.localeCompare(b.lastName);
      });

    return {
      success: true,
      data: {
        trainingId: training.id,
        date: training.date,
        topic: training.topic,
        pendingPlayers,
      },
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, 'Nie udało się obsłużyć ankiety.') };
  }
}

const SURVEY_TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPublicSurveySession(token: string): Promise<{
  success: boolean;
  data?: PublicSurveyInfo;
  isExpired?: boolean;
  error?: string;
}> {
  try {
    if (typeof token !== 'string' || !SURVEY_TOKEN_PATTERN.test(token)) {
      return { success: false, error: 'Link do ankiety jest nieprawidłowy.' };
    }

    const { data: survey, error: surveyError } = await supabaseAdmin
      .from('post_training_surveys')
      .select('id, training_id, player_id, expires_at, is_completed, survey_variant, recipient')
      .eq('token', token)
      .maybeSingle();

    if (surveyError) throw surveyError;
    if (!survey) return { success: false, error: 'Nie znaleziono ankiety.' };
    if (survey.is_completed) return { success: false, error: 'Ta ankieta została już wypełniona.' };
    if (!survey.expires_at || new Date(survey.expires_at) <= new Date()) {
      return { success: false, isExpired: true, error: 'Ankieta wygasła.' };
    }

    const [{ data: training, error: trainingError }, { data: player, error: playerError }] =
      await Promise.all([
        supabaseAdmin
          .from('trainings')
          .select('date, topic')
          .eq('id', survey.training_id)
          .maybeSingle(),
        supabaseAdmin
          .from('players')
          .select('first_name, last_name')
          .eq('id', survey.player_id)
          .maybeSingle(),
      ]);

    if (trainingError) throw trainingError;
    if (playerError) throw playerError;
    if (!training || !player) return { success: false, error: 'Nie znaleziono danych ankiety.' };

    return {
      success: true,
      data: {
        trainingDate: training.date,
        trainingTopic: training.topic,
        playerName: `${player.first_name} ${player.last_name}`,
        surveyVariant: (survey.survey_variant as SurveyVariant) ?? 'standard',
        recipient: survey.recipient === 'parent' ? 'parent' : 'player',
      },
    };
  } catch (err: unknown) {
    console.error('Failed to load public survey session:', err);
    return {
      success: false,
      error: 'Nie udało się załadować ankiety.',
    };
  }
}

function validateSurveyRatings(
  variant: SurveyVariant,
  payload: {
    fatigue: number;
    mood: number;
    enjoyment: number;
    belonging: number;
    satisfaction?: number | null;
  }
): string | null {
  const { fatigue, mood, enjoyment, belonging, satisfaction } = payload;

  if (variant === 'kids_3') {
    const allowedKids3 = new Set([1, 3, 5]);
    if (
      !allowedKids3.has(fatigue) ||
      !allowedKids3.has(mood) ||
      !allowedKids3.has(enjoyment) ||
      !allowedKids3.has(belonging)
    ) {
      return 'W tej wersji ankiety odpowiedzi muszą mieć wartość 1, 3 lub 5.';
    }
    if (satisfaction !== null && satisfaction !== undefined) {
      return 'Ta wersja ankiety nie obsługuje oceny zadowolenia.';
    }
    return null;
  }

  const isValid1to5 = (v: unknown): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5;

  if (
    !isValid1to5(fatigue) ||
    !isValid1to5(mood) ||
    !isValid1to5(enjoyment) ||
    !isValid1to5(belonging) ||
    !isValid1to5(satisfaction)
  ) {
    return 'Oceny muszą mieścić się w przedziale 1–5.';
  }

  return null;
}

export async function submitPublicSurveyResponse(payload: {
  token: string;
  fatigue: number;
  mood: number;
  enjoyment: number;
  belonging: number;
  satisfaction?: number | null;
  feedbackNote?: string;
}) {
  try {
    const { token, fatigue, mood, enjoyment, belonging, satisfaction, feedbackNote } = payload;
    if (typeof token !== 'string' || !SURVEY_TOKEN_PATTERN.test(token)) {
      return { success: false, error: 'Link do ankiety jest nieprawidłowy.' };
    }
    if (feedbackNote !== undefined && (typeof feedbackNote !== 'string' || feedbackNote.length > 1000)) {
      return { success: false, error: 'Wiadomość może mieć maksymalnie 1000 znaków.' };
    }

    const { data: survey, error: surveyError } = await supabaseAdmin
      .from('post_training_surveys')
      .select('id, expires_at, is_completed, survey_variant')
      .eq('token', token)
      .maybeSingle();

    if (surveyError) throw surveyError;
    if (!survey) return { success: false, error: 'Nie znaleziono ankiety.' };
    if (survey.is_completed) return { success: false, error: 'Ta ankieta została już wypełniona.' };

    const variant = ((survey.survey_variant as SurveyVariant | undefined) ?? 'standard');
    const validationError = validateSurveyRatings(variant, {
      fatigue,
      mood,
      enjoyment,
      belonging,
      satisfaction,
    });
    if (validationError) {
      return { success: false, error: validationError };
    }

    const now = new Date().toISOString();
    const { data: updatedSurvey, error: updateError } = await supabaseAdmin
      .from('post_training_surveys')
      .update({
        fatigue,
        mood,
        enjoyment,
        belonging,
        satisfaction: variant === 'kids_3' ? null : (satisfaction ?? null),
        feedback_note: feedbackNote?.trim() || null,
        is_completed: true,
        completed_at: now,
        updated_at: now,
      })
      .eq('id', survey.id)
      .eq('token', token)
      .eq('is_completed', false)
      .gt('expires_at', now)
      .select('id')
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updatedSurvey) {
      return { success: false, error: 'Ankieta wygasła lub została już wypełniona.' };
    }

    return { success: true };
  } catch (err: unknown) {
    console.error('Failed to submit public survey response:', err);
    return {
      success: false,
      error: 'Nie udało się zapisać ankiety.',
    };
  }
}

export async function submitInPersonSurveyResponse(payload: {
  trainingId: string;
  playerId: string;
  fatigue: number;
  mood: number;
  enjoyment: number;
  belonging: number;
  satisfaction?: number | null;
  feedbackNote?: string;
}) {
  try {
    const { trainingId, playerId, fatigue, mood, enjoyment, belonging, satisfaction, feedbackNote } = payload;

    if (!trainingId || !playerId) {
      return { success: false, error: 'Nieprawidłowa jednostka lub zawodnik.' };
    }
    if (feedbackNote !== undefined && (typeof feedbackNote !== 'string' || feedbackNote.length > 1000)) {
      return { success: false, error: 'Wiadomość może mieć maksymalnie 1000 znaków.' };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Brak autoryzacji.' };

    const { data: training, error: trainingError } = await supabaseAdmin
      .from('trainings')
      .select('id, club_id, team_id, lead_coach_id')
      .eq('id', trainingId)
      .maybeSingle();

    if (trainingError || !training) {
      return { success: false, error: 'Nie znaleziono jednostki treningowej.' };
    }

    if (!(await isAuthorizedSurveyCoach(user.id, training))) {
      return { success: false, error: 'Brak uprawnień do tej jednostki.' };
    }

    const { data: attendance, error: attendanceError } = await supabaseAdmin
      .from('evaluations')
      .select('is_present')
      .eq('training_id', trainingId)
      .eq('player_id', playerId)
      .maybeSingle();

    if (attendanceError) throw attendanceError;
    if (!attendance?.is_present) {
      return { success: false, error: 'Ankietę może wypełnić tylko obecny zawodnik.' };
    }

    const { data: survey, error: surveyError } = await supabaseAdmin
      .from('post_training_surveys')
      .select('id, expires_at, is_completed, survey_variant')
      .eq('training_id', trainingId)
      .eq('player_id', playerId)
      .maybeSingle();

    if (surveyError) throw surveyError;
    if (!survey) return { success: false, error: 'Nie znaleziono ankiety dla tego zawodnika.' };
    if (survey.is_completed) {
      return { success: false, error: 'Ta ankieta została już wypełniona.' };
    }
    if (survey.expires_at && new Date(survey.expires_at) < new Date()) {
      return { success: false, error: 'Czas na wypełnienie ankiety upłynął.' };
    }

    const variant = ((survey.survey_variant as SurveyVariant | undefined) ?? 'standard');
    const validationError = validateSurveyRatings(variant, {
      fatigue,
      mood,
      enjoyment,
      belonging,
      satisfaction,
    });
    if (validationError) {
      return { success: false, error: validationError };
    }

    const now = new Date().toISOString();
    const { data: updatedSurvey, error: updateError } = await supabaseAdmin
      .from('post_training_surveys')
      .update({
        fatigue,
        mood,
        enjoyment,
        belonging,
        satisfaction: variant === 'kids_3' ? null : (satisfaction ?? null),
        feedback_note: feedbackNote?.trim() || null,
        is_completed: true,
        completed_at: now,
        updated_at: now,
      })
      .eq('id', survey.id)
      .eq('is_completed', false)
      .gt('expires_at', new Date().toISOString())
      .select('id')
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updatedSurvey) {
      return { success: false, error: 'Ankieta wygasła lub została już wypełniona.' };
    }

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Nie udało się zapisać ankiety na miejscu.',
    };
  }
}