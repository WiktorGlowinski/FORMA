-- Katalog powiadomień push: preferencje, rozszerzony CHECK, cisza nocna 7:30–21:30
-- i nowe funkcje selektorów kandydatów.

ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS upcoming_training boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS evaluate_followup boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS survey_not_sent boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS survey_low_response boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS player_signals boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS coordinator_daily boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS daily_unevaluated boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS daily_plans boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS daily_signals boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS coordinator_weekly boolean NOT NULL DEFAULT false;

ALTER TABLE public.notification_log
  DROP CONSTRAINT IF EXISTS notification_log_kind_check;

ALTER TABLE public.notification_log
  ADD CONSTRAINT notification_log_kind_check CHECK (kind IN (
    'evaluate_reminder',
    'plan_draft_reminder',
    'readiness_digest',
    'test',
    'upcoming_training',
    'evaluate_followup',
    'survey_not_sent',
    'survey_low_response',
    'signals_digest',
    'coordinator_daily',
    'coordinator_weekly'
  ));

-- Istniejące selektory: dodanie ciszy nocnej (7:30–21:30 Europe/Warsaw)
CREATE OR REPLACE FUNCTION public.get_evaluate_reminder_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  training_id uuid,
  club_id uuid,
  user_id uuid,
  team_name text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    training.id,
    training.club_id,
    coach.id,
    team.name
  FROM public.trainings AS training
  JOIN public.teams AS team
    ON team.id = training.team_id
    AND team.club_id = training.club_id
  JOIN public.profiles AS coach
    ON coach.id = training.lead_coach_id
    AND coach.club_id = training.club_id
    AND coach.role = 'coach'::public.user_role
    AND coach.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coach.id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND training.end_time IS NOT NULL
    AND training.date BETWEEN p_now::date - 1 AND p_now::date
    AND training.status <> 'cancelled'::public.training_status
    AND training.evaluation_status <> 'completed'::public.evaluation_status
    AND COALESCE(preferences.evaluate_reminder, true)
    AND ((training.date + training.end_time) AT TIME ZONE 'Europe/Warsaw')
      > ((p_now AT TIME ZONE 'Europe/Warsaw') - interval '6 hours')
    AND ((training.date + training.end_time) AT TIME ZONE 'Europe/Warsaw')
      <= ((p_now AT TIME ZONE 'Europe/Warsaw') - interval '30 minutes')
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coach.id
        AND subscription.club_id = training.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coach.id
        AND log.kind = 'evaluate_reminder'
        AND log.ref_key = training.id::text
    );
$$;

CREATE OR REPLACE FUNCTION public.get_plan_draft_reminder_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  training_id uuid,
  club_id uuid,
  user_id uuid,
  team_name text,
  start_time time without time zone,
  plan_status text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    training.id,
    training.club_id,
    coach.id,
    team.name,
    training.start_time,
    plan.status::text
  FROM public.trainings AS training
  JOIN public.teams AS team
    ON team.id = training.team_id
    AND team.club_id = training.club_id
  LEFT JOIN public.club_training_settings AS settings
    ON settings.club_id = training.club_id
  JOIN public.profiles AS coach
    ON coach.id = training.lead_coach_id
    AND coach.club_id = training.club_id
    AND coach.role = 'coach'::public.user_role
    AND coach.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coach.id
  LEFT JOIN public.session_plans AS plan
    ON plan.training_id = training.id
    AND plan.club_id = training.club_id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND COALESCE(settings.session_plans_enabled, true)
    AND training.status = 'scheduled'::public.training_status
    AND training.date = p_now::date + 1
    AND p_now::time >= time '18:00'
    AND p_now::time <= time '21:30'
    AND (plan.id IS NULL OR plan.status = 'draft'::public.session_plan_status)
    AND COALESCE(preferences.plan_draft_reminder, true)
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coach.id
        AND subscription.club_id = training.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coach.id
        AND log.kind = 'plan_draft_reminder'
        AND log.ref_key = training.id::text
    );
$$;

CREATE OR REPLACE FUNCTION public.get_readiness_digest_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  user_id uuid,
  club_id uuid,
  missing_count integer,
  ref_key text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH gaps AS (
    SELECT settings.club_id, count(*)::integer AS missing_count
    FROM public.club_training_settings AS settings
    JOIN public.trainings AS training
      ON training.club_id = settings.club_id
      AND training.date BETWEEN p_now::date - 13 AND p_now::date
      AND training.status <> 'cancelled'::public.training_status
      AND ((training.date + COALESCE(training.end_time, training.start_time))
        AT TIME ZONE 'Europe/Warsaw') < (p_now AT TIME ZONE 'Europe/Warsaw')
    LEFT JOIN public.session_plans AS plan
      ON plan.training_id = training.id
      AND plan.club_id = training.club_id
    WHERE settings.program_profile = 'pzpn'::public.training_program_profile
      AND (plan.id IS NULL OR plan.status = 'draft'::public.session_plan_status)
    GROUP BY settings.club_id
    HAVING count(*) > 0
  )
  SELECT
    coordinator.id,
    gaps.club_id,
    gaps.missing_count,
    to_char(p_now::date, 'YYYY-MM-DD')
  FROM gaps
  JOIN public.profiles AS coordinator
    ON coordinator.club_id = gaps.club_id
    AND coordinator.role = 'coordinator'::public.user_role
    AND coordinator.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coordinator.id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND p_now::time >= time '19:00'
    AND p_now::time <= time '21:30'
    AND COALESCE(preferences.readiness_digest, true)
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coordinator.id
        AND subscription.club_id = gaps.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coordinator.id
        AND log.kind = 'readiness_digest'
        AND log.ref_key = to_char(p_now::date, 'YYYY-MM-DD')
    );
$$;

-- 1. upcoming_training: trening dziś, start za 1–2 h
CREATE OR REPLACE FUNCTION public.get_upcoming_training_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  training_id uuid,
  club_id uuid,
  user_id uuid,
  team_name text,
  start_time time without time zone,
  field_name text,
  plan_status text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    training.id,
    training.club_id,
    coach.id,
    team.name,
    training.start_time,
    training.location AS field_name,
    COALESCE(plan.status::text, 'none') AS plan_status
  FROM public.trainings AS training
  JOIN public.teams AS team
    ON team.id = training.team_id
    AND team.club_id = training.club_id
  JOIN public.profiles AS coach
    ON coach.id = training.lead_coach_id
    AND coach.club_id = training.club_id
    AND coach.role = 'coach'::public.user_role
    AND coach.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coach.id
  LEFT JOIN public.session_plans AS plan
    ON plan.training_id = training.id
    AND plan.club_id = training.club_id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND training.date = p_now::date
    AND training.status = 'scheduled'::public.training_status
    AND ((training.date + training.start_time) AT TIME ZONE 'Europe/Warsaw')
      >= ((p_now AT TIME ZONE 'Europe/Warsaw') + interval '1 hour')
    AND ((training.date + training.start_time) AT TIME ZONE 'Europe/Warsaw')
      <= ((p_now AT TIME ZONE 'Europe/Warsaw') + interval '2 hours')
    AND COALESCE(preferences.upcoming_training, true)
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coach.id
        AND subscription.club_id = training.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coach.id
        AND log.kind = 'upcoming_training'
        AND log.ref_key = training.id::text
    );
$$;

-- 2. evaluate_followup: wczorajszy trening nieoceniony, 9:00–12:00
CREATE OR REPLACE FUNCTION public.get_evaluate_followup_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  training_id uuid,
  club_id uuid,
  user_id uuid,
  team_name text,
  ref_key text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    training.id,
    training.club_id,
    coach.id,
    team.name,
    training.id::text || ':2' AS ref_key
  FROM public.trainings AS training
  JOIN public.teams AS team
    ON team.id = training.team_id
    AND team.club_id = training.club_id
  JOIN public.profiles AS coach
    ON coach.id = training.lead_coach_id
    AND coach.club_id = training.club_id
    AND coach.role = 'coach'::public.user_role
    AND coach.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coach.id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND p_now::time >= time '09:00'
    AND p_now::time < time '12:00'
    AND training.date = p_now::date - 1
    AND training.status <> 'cancelled'::public.training_status
    AND training.evaluation_status <> 'completed'::public.evaluation_status
    AND COALESCE(preferences.evaluate_followup, true)
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coach.id
        AND subscription.club_id = training.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coach.id
        AND log.kind = 'evaluate_followup'
        AND log.ref_key = training.id::text || ':2'
    );
$$;

-- 3. survey_not_sent: ocena zakończona 1–4 h temu, brak ankiet, ≥1 z 3 poprzednich miało ankiety
CREATE OR REPLACE FUNCTION public.get_survey_not_sent_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  training_id uuid,
  club_id uuid,
  user_id uuid,
  team_name text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    training.id,
    training.club_id,
    coach.id,
    team.name
  FROM public.trainings AS training
  JOIN public.teams AS team
    ON team.id = training.team_id
    AND team.club_id = training.club_id
  JOIN public.profiles AS coach
    ON coach.id = training.lead_coach_id
    AND coach.club_id = training.club_id
    AND coach.role = 'coach'::public.user_role
    AND coach.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coach.id
  CROSS JOIN LATERAL (
    SELECT MAX(evaluation.updated_at) AS completed_at
    FROM public.evaluations AS evaluation
    WHERE evaluation.training_id = training.id
      AND evaluation.club_id = training.club_id
  ) AS eval_meta
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND training.status <> 'cancelled'::public.training_status
    AND training.evaluation_status = 'completed'::public.evaluation_status
    AND eval_meta.completed_at IS NOT NULL
    AND eval_meta.completed_at >= ((p_now AT TIME ZONE 'Europe/Warsaw') - interval '4 hours')
    AND eval_meta.completed_at <= ((p_now AT TIME ZONE 'Europe/Warsaw') - interval '1 hour')
    AND COALESCE(preferences.survey_not_sent, true)
    AND NOT EXISTS (
      SELECT 1
      FROM public.post_training_surveys AS survey
      WHERE survey.training_id = training.id
        AND survey.club_id = training.club_id
    )
    AND EXISTS (
      SELECT 1
      FROM (
        SELECT prev.id, prev.club_id
        FROM public.trainings AS prev
        WHERE prev.club_id = training.club_id
          AND prev.team_id = training.team_id
          AND prev.id <> training.id
          AND prev.status <> 'cancelled'::public.training_status
          AND (prev.date < training.date
            OR (prev.date = training.date AND prev.start_time < training.start_time))
        ORDER BY prev.date DESC, prev.start_time DESC
        LIMIT 3
      ) AS recent_trainings
      JOIN public.post_training_surveys AS prev_survey
        ON prev_survey.training_id = recent_trainings.id
        AND prev_survey.club_id = recent_trainings.club_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coach.id
        AND subscription.club_id = training.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coach.id
        AND log.kind = 'survey_not_sent'
        AND log.ref_key = training.id::text
    );
$$;

-- 4. survey_low_response: wczorajszy trening z ankietami, 9:00–12:00, expires_at > now, < 50%
CREATE OR REPLACE FUNCTION public.get_survey_low_response_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  training_id uuid,
  club_id uuid,
  user_id uuid,
  team_name text,
  answered integer,
  total integer,
  expires_at timestamp with time zone
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH survey_stats AS (
    SELECT
      survey.training_id,
      survey.club_id,
      count(*) FILTER (WHERE survey.is_completed)::integer AS answered,
      count(*)::integer AS total,
      MAX(survey.expires_at) AS expires_at
    FROM public.post_training_surveys AS survey
    GROUP BY survey.training_id, survey.club_id
    HAVING count(*) > 0
      AND (count(*) FILTER (WHERE survey.is_completed)) * 2 < count(*)
  )
  SELECT
    training.id,
    training.club_id,
    coach.id,
    team.name,
    survey_stats.answered,
    survey_stats.total,
    survey_stats.expires_at
  FROM public.trainings AS training
  JOIN survey_stats
    ON survey_stats.training_id = training.id
    AND survey_stats.club_id = training.club_id
  JOIN public.teams AS team
    ON team.id = training.team_id
    AND team.club_id = training.club_id
  JOIN public.profiles AS coach
    ON coach.id = training.lead_coach_id
    AND coach.club_id = training.club_id
    AND coach.role = 'coach'::public.user_role
    AND coach.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coach.id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND p_now::time >= time '09:00'
    AND p_now::time < time '12:00'
    AND training.date = p_now::date - 1
    AND training.status <> 'cancelled'::public.training_status
    AND survey_stats.expires_at > (p_now AT TIME ZONE 'Europe/Warsaw')
    AND COALESCE(preferences.survey_low_response, true)
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coach.id
        AND subscription.club_id = training.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coach.id
        AND log.kind = 'survey_low_response'
        AND log.ref_key = training.id::text
    );
$$;

-- 5. coordinator_daily: 19:00–21:30 (z ciszą nocną)
CREATE OR REPLACE FUNCTION public.get_coordinator_daily_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  user_id uuid,
  club_id uuid,
  unevaluated_count integer,
  missing_plans_count integer,
  signals_count integer,
  ref_key text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH club_counts AS (
    SELECT
      club.id AS club_id,
      COALESCE((
        SELECT count(*)::integer
        FROM public.trainings AS training
        WHERE training.club_id = club.id
          AND training.status <> 'cancelled'::public.training_status
          AND training.evaluation_status <> 'completed'::public.evaluation_status
          AND training.date >= p_now::date - 14
          AND ((training.date + COALESCE(training.end_time, training.start_time))
            AT TIME ZONE 'Europe/Warsaw') < ((p_now AT TIME ZONE 'Europe/Warsaw') - interval '24 hours')
      ), 0) AS unevaluated_count,
      CASE
        WHEN COALESCE(settings.session_plans_enabled, true) THEN COALESCE((
          SELECT count(*)::integer
          FROM public.trainings AS training
          LEFT JOIN public.session_plans AS plan
            ON plan.training_id = training.id
            AND plan.club_id = training.club_id
          WHERE training.club_id = club.id
            AND training.status = 'scheduled'::public.training_status
            AND training.date BETWEEN p_now::date AND p_now::date + 7
            AND (plan.id IS NULL OR plan.status = 'draft'::public.session_plan_status)
        ), 0)
        ELSE 0
      END AS missing_plans_count,
      0::integer AS signals_count
    FROM public.clubs AS club
    LEFT JOIN public.club_training_settings AS settings
      ON settings.club_id = club.id
  )
  SELECT
    coordinator.id,
    club_counts.club_id,
    CASE WHEN COALESCE(preferences.daily_unevaluated, true)
      THEN club_counts.unevaluated_count ELSE 0 END AS unevaluated_count,
    CASE WHEN COALESCE(preferences.daily_plans, true)
      THEN club_counts.missing_plans_count ELSE 0 END AS missing_plans_count,
    CASE WHEN COALESCE(preferences.daily_signals, true)
      THEN club_counts.signals_count ELSE 0 END AS signals_count,
    to_char(p_now::date, 'YYYY-MM-DD') AS ref_key
  FROM club_counts
  JOIN public.profiles AS coordinator
    ON coordinator.club_id = club_counts.club_id
    AND coordinator.role = 'coordinator'::public.user_role
    AND coordinator.is_active IS DISTINCT FROM false
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coordinator.id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND p_now::time >= time '19:00'
    AND p_now::time <= time '21:30'
    AND COALESCE(preferences.coordinator_daily, true)
    AND (
      CASE WHEN COALESCE(preferences.daily_unevaluated, true)
        THEN club_counts.unevaluated_count ELSE 0 END
      + CASE WHEN COALESCE(preferences.daily_plans, true)
        THEN club_counts.missing_plans_count ELSE 0 END
      + CASE WHEN COALESCE(preferences.daily_signals, true)
        THEN club_counts.signals_count ELSE 0 END
    ) > 0
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coordinator.id
        AND subscription.club_id = club_counts.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coordinator.id
        AND log.kind = 'coordinator_daily'
        AND log.ref_key = to_char(p_now::date, 'YYYY-MM-DD')
    );
$$;

-- 6. coordinator_weekly: poniedziałek 8:00–11:00, domyślnie wyłączone
CREATE OR REPLACE FUNCTION public.get_coordinator_weekly_candidates(
  p_now timestamp without time zone DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')
)
RETURNS TABLE (
  user_id uuid,
  club_id uuid,
  ref_key text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    coordinator.id,
    coordinator.club_id,
    to_char(p_now::date, 'YYYY-MM-DD') AS ref_key
  FROM public.profiles AS coordinator
  LEFT JOIN public.notification_preferences AS preferences
    ON preferences.user_id = coordinator.id
  WHERE p_now::time >= time '07:30'
    AND p_now::time <= time '21:30'
    AND EXTRACT(ISODOW FROM p_now) = 1
    AND p_now::time >= time '08:00'
    AND p_now::time < time '11:00'
    AND coordinator.role = 'coordinator'::public.user_role
    AND coordinator.club_id IS NOT NULL
    AND coordinator.is_active IS DISTINCT FROM false
    AND COALESCE(preferences.coordinator_weekly, false) = true
    AND EXISTS (
      SELECT 1
      FROM public.push_subscriptions AS subscription
      WHERE subscription.user_id = coordinator.id
        AND subscription.club_id = coordinator.club_id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_log AS log
      WHERE log.user_id = coordinator.id
        AND log.kind = 'coordinator_weekly'
        AND log.ref_key = to_char(p_now::date, 'YYYY-MM-DD')
    );
$$;

REVOKE ALL ON FUNCTION public.get_evaluate_reminder_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_evaluate_reminder_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_plan_draft_reminder_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_plan_draft_reminder_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_readiness_digest_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_readiness_digest_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_upcoming_training_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_upcoming_training_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_evaluate_followup_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_evaluate_followup_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_survey_not_sent_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_survey_not_sent_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_survey_low_response_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_survey_low_response_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_coordinator_daily_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_coordinator_daily_candidates(timestamp without time zone)
  TO service_role;
REVOKE ALL ON FUNCTION public.get_coordinator_weekly_candidates(timestamp without time zone)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_coordinator_weekly_candidates(timestamp without time zone)
  TO service_role;
