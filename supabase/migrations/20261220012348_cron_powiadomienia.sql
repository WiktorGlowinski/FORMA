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
  WHERE training.end_time IS NOT NULL
    AND training.status <> 'cancelled'::public.training_status
    AND training.evaluation_status <> 'completed'::public.evaluation_status
    AND COALESCE(preferences.evaluate_reminder, true)
    AND ((training.date + training.end_time) AT TIME ZONE 'Europe/Warsaw')
      > ((p_now AT TIME ZONE 'Europe/Warsaw') - interval '45 minutes')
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
  WHERE COALESCE(settings.session_plans_enabled, true)
    AND training.status = 'scheduled'::public.training_status
    AND training.date = p_now::date + 1
    AND p_now::time >= time '18:00'
    AND p_now::time < time '18:15'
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
  WHERE p_now::time >= time '19:00'
    AND p_now::time < time '19:15'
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

CREATE OR REPLACE FUNCTION public.reserve_notification_log(
  p_user_id uuid,
  p_kind text,
  p_ref_key text
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  INSERT INTO public.notification_log (user_id, kind, ref_key)
  VALUES (p_user_id, p_kind, p_ref_key)
  ON CONFLICT (user_id, kind, ref_key) DO NOTHING
  RETURNING id;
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
REVOKE ALL ON FUNCTION public.reserve_notification_log(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_notification_log(uuid, text, text)
  TO service_role;