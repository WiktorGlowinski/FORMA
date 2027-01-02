CREATE TABLE public.app_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK (kind IN ('ai_call', 'ai_error', 'ai_fallback', 'server_error')),
  source text NOT NULL CHECK (char_length(source) <= 100),
  club_id uuid REFERENCES public.clubs(id) ON DELETE SET NULL,
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  tokens_in integer CHECK (tokens_in IS NULL OR tokens_in >= 0),
  tokens_out integer CHECK (tokens_out IS NULL OR tokens_out >= 0),
  message text CHECK (message IS NULL OR char_length(message) <= 300)
);

CREATE INDEX app_events_created_at_kind_idx
  ON public.app_events (created_at DESC, kind);

ALTER TABLE public.app_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY app_events_master_admin_select
  ON public.app_events FOR SELECT TO authenticated
  USING (
    public.get_auth_role() = 'master_admin'
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()
        AND profile.role = 'master_admin'
        AND profile.is_active IS TRUE
    )
  );

CREATE POLICY app_events_service_role_insert
  ON public.app_events FOR INSERT TO service_role
  WITH CHECK (true);

REVOKE ALL ON TABLE public.app_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.app_events TO authenticated;
GRANT INSERT ON TABLE public.app_events TO service_role;

CREATE OR REPLACE FUNCTION public.get_system_health()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF public.get_auth_role() IS DISTINCT FROM 'master_admin' THEN
    RAISE EXCEPTION 'Ta operacja wymaga uprawnień master admina.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = auth.uid()
      AND profile.role = 'master_admin'
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Ta operacja wymaga aktywnego konta master admina.' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'cron_runs',
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'status', run.status,
          'started_at', run.start_time,
          'finished_at', run.end_time,
          'message', run.return_message
        )
        ORDER BY run.start_time DESC
      )
      FROM (
        SELECT details.status, details.start_time, details.end_time, details.return_message
        FROM cron.job_run_details AS details
        JOIN cron.job AS job ON job.jobid = details.jobid
        WHERE job.jobname = 'forma-notifications'
        ORDER BY details.start_time DESC
        LIMIT 10
      ) AS run
    ), '[]'::jsonb),
    'http_errors_24h',
    COALESCE((
      SELECT count(*)
      FROM net._http_response AS response
      WHERE response.created >= now() - interval '24 hours'
        AND (
          response.status_code >= 400
          OR response.error_msg IS NOT NULL
        )
    ), 0),
    'http_timeouts_24h',
    COALESCE((
      SELECT count(*)
      FROM net._http_response AS response
      WHERE response.created >= now() - interval '24 hours'
        AND response.timed_out IS TRUE
    ), 0),
    'latest_migration',
    (
      SELECT migrations.version::text
      FROM supabase_migrations.schema_migrations AS migrations
      ORDER BY migrations.version DESC
      LIMIT 1
    )
  )
  INTO v_result;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_usage_by_club(p_days integer)
RETURNS TABLE (
  club_id uuid,
  club_name text,
  active_users bigint,
  trainings bigint,
  evaluated_percent numeric,
  survey_return_percent numeric,
  ready_plans bigint,
  total_plans bigint,
  push_subscriptions bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.get_auth_role() IS DISTINCT FROM 'master_admin' THEN
    RAISE EXCEPTION 'Ta operacja wymaga uprawnień master admina.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = auth.uid()
      AND profile.role = 'master_admin'
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Ta operacja wymaga aktywnego konta master admina.' USING ERRCODE = '42501';
  END IF;

  IF p_days IS NULL OR p_days < 1 OR p_days > 365 THEN
    RAISE EXCEPTION 'Zakres musi wynosić od 1 do 365 dni.' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    club.id,
    club.name,
    (
      SELECT count(*)
      FROM public.profiles AS profile
      JOIN auth.users AS auth_user ON auth_user.id = profile.id
      WHERE profile.club_id = club.id
        AND profile.is_active IS TRUE
        AND auth_user.last_sign_in_at >= now() - make_interval(days => p_days)
    ),
    (
      SELECT count(*)
      FROM public.trainings AS training
      WHERE training.club_id = club.id
        AND training.date >= current_date - p_days
    ),
    COALESCE((
      SELECT round(
        100.0 * count(*) FILTER (WHERE training.evaluation_status = 'completed')
        / NULLIF(count(*), 0),
        1
      )
      FROM public.trainings AS training
      WHERE training.club_id = club.id
        AND training.date >= current_date - p_days
    ), 0::numeric),
    COALESCE((
      SELECT round(
        100.0 * count(*) FILTER (WHERE survey.is_completed IS TRUE)
        / NULLIF(count(*), 0),
        1
      )
      FROM public.post_training_surveys AS survey
      JOIN public.trainings AS training
        ON training.id = survey.training_id
       AND training.club_id = survey.club_id
      WHERE survey.club_id = club.id
        AND training.date >= current_date - p_days
    ), 0::numeric),
    (
      SELECT count(*)
      FROM public.session_plans AS plan
      WHERE plan.club_id = club.id
        AND plan.created_at >= now() - make_interval(days => p_days)
        AND plan.status = 'ready'
    ),
    (
      SELECT count(*)
      FROM public.session_plans AS plan
      WHERE plan.club_id = club.id
        AND plan.created_at >= now() - make_interval(days => p_days)
    ),
    (
      SELECT count(*)
      FROM public.push_subscriptions AS subscription
      WHERE subscription.club_id = club.id
    )
  FROM public.clubs AS club
  ORDER BY club.name;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_data_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF public.get_auth_role() IS DISTINCT FROM 'master_admin' THEN
    RAISE EXCEPTION 'Ta operacja wymaga uprawnień master admina.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = auth.uid()
      AND profile.role = 'master_admin'
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Ta operacja wymaga aktywnego konta master admina.' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'tables',
    COALESCE((
      SELECT jsonb_object_agg(
        requested.table_name,
        greatest(COALESCE(relation.reltuples, 0), 0)::bigint
      )
      FROM (
        VALUES
          ('clubs'),
          ('profiles'),
          ('players'),
          ('teams'),
          ('trainings'),
          ('evaluations'),
          ('evaluation_reviews'),
          ('post_training_surveys'),
          ('session_plans'),
          ('push_subscriptions'),
          ('notification_log'),
          ('audit_logs'),
          ('bug_reports')
      ) AS requested(table_name)
      LEFT JOIN pg_namespace AS namespace ON namespace.nspname = 'public'
      LEFT JOIN pg_class AS relation
        ON relation.relname = requested.table_name
       AND relation.relnamespace = namespace.oid
    ), '{}'::jsonb),
    'audit_logs_bytes',
    pg_total_relation_size('public.audit_logs'::regclass),
    'session_plan_images_bytes',
    COALESCE((
      SELECT sum(
        CASE
          WHEN objects.metadata ->> 'size' ~ '^[0-9]+$'
            THEN (objects.metadata ->> 'size')::bigint
          ELSE 0
        END
      )
      FROM storage.objects AS objects
      WHERE objects.bucket_id = 'session-plan-images'
    ), 0)
  )
  INTO v_result;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_notification_stats(p_days integer)
RETURNS TABLE (
  sent_day date,
  kind text,
  sent_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.get_auth_role() IS DISTINCT FROM 'master_admin' THEN
    RAISE EXCEPTION 'Ta operacja wymaga uprawnień master admina.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = auth.uid()
      AND profile.role = 'master_admin'
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Ta operacja wymaga aktywnego konta master admina.' USING ERRCODE = '42501';
  END IF;

  IF p_days IS NULL OR p_days < 1 OR p_days > 365 THEN
    RAISE EXCEPTION 'Zakres musi wynosić od 1 do 365 dni.' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    log.sent_at::date,
    log.kind,
    count(*)
  FROM public.notification_log AS log
  WHERE log.sent_at >= now() - make_interval(days => p_days)
  GROUP BY log.sent_at::date, log.kind
  ORDER BY log.sent_at::date, log.kind;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_old_audit_logs(p_months integer DEFAULT 12)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_count bigint;
BEGIN
  IF public.get_auth_role() IS DISTINCT FROM 'master_admin' THEN
    RAISE EXCEPTION 'Ta operacja wymaga uprawnień master admina.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = auth.uid()
      AND profile.role = 'master_admin'
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Ta operacja wymaga aktywnego konta master admina.' USING ERRCODE = '42501';
  END IF;

  IF p_months IS NULL OR p_months < 1 OR p_months > 120 THEN
    RAISE EXCEPTION 'Liczba miesięcy musi wynosić od 1 do 120.' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.audit_logs AS audit_log
  WHERE audit_log.created_at < now() - make_interval(months => p_months);

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.get_system_health()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_system_health() TO authenticated;

REVOKE ALL ON FUNCTION public.get_usage_by_club(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_usage_by_club(integer) TO authenticated;

REVOKE ALL ON FUNCTION public.get_data_stats()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_data_stats() TO authenticated;

REVOKE ALL ON FUNCTION public.get_notification_stats(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_notification_stats(integer) TO authenticated;

REVOKE ALL ON FUNCTION public.purge_old_audit_logs(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.purge_old_audit_logs(integer) TO authenticated;