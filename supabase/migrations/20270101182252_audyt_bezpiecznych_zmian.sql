DROP TRIGGER IF EXISTS tr_evaluation_audit ON public.evaluations;

COMMENT ON FUNCTION public.log_evaluation_audit() IS
  'Nie używana: dublujący wyzwalacz tr_evaluation_audit został usunięty; audit_evaluations_changes pozostaje źródłem audytu ocen.';

ALTER TABLE public.audit_logs
  ALTER COLUMN club_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS changed_fields text[],
  ADD COLUMN IF NOT EXISTS actor_role text;

CREATE OR REPLACE FUNCTION public.audit_business_record_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_source jsonb;
  v_club_id uuid;
  v_record_id uuid;
  v_changed_fields text[];
  v_old_data jsonb;
  v_new_data jsonb;
  v_field text;
  v_old_value jsonb;
  v_new_value jsonb;
  v_sqlstate text;
BEGIN
  BEGIN
    IF TG_OP = 'INSERT' THEN
      v_new := to_jsonb(NEW);
      v_source := v_new;
    ELSIF TG_OP = 'DELETE' THEN
      v_old := to_jsonb(OLD);
      v_source := v_old;
    ELSE
      v_old := to_jsonb(OLD);
      v_new := to_jsonb(NEW);
      v_source := v_new;
    END IF;

    IF NOT (v_source ? 'id') OR NULLIF(v_source ->> 'id', '') IS NULL THEN
      IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
      RETURN NEW;
    END IF;

    v_record_id := (v_source ->> 'id')::uuid;
    v_club_id := NULLIF(v_source ->> 'club_id', '')::uuid;

    IF TG_OP = 'UPDATE' THEN
      SELECT array_agg(field ORDER BY field)
      INTO v_changed_fields
      FROM (
        SELECT jsonb_object_keys(v_old) AS field
        UNION
        SELECT jsonb_object_keys(v_new) AS field
      ) AS fields
      WHERE field NOT IN ('updated_at', 'updated_by')
        AND left(field, 5) <> 'last_'
        AND (v_old -> field) IS DISTINCT FROM (v_new -> field);

      IF COALESCE(cardinality(v_changed_fields), 0) = 0 THEN
        RETURN NEW;
      END IF;
    ELSE
      v_changed_fields := ARRAY(
        SELECT key
        FROM jsonb_object_keys(v_source) AS row_fields(key)
        ORDER BY key
      );
    END IF;

    IF TG_OP IN ('UPDATE', 'DELETE') THEN
      v_old_data := '{}'::jsonb;
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
      v_new_data := '{}'::jsonb;
    END IF;

    FOREACH v_field IN ARRAY v_changed_fields LOOP
      v_old_value := CASE WHEN v_old ? v_field THEN v_old -> v_field ELSE NULL END;
      v_new_value := CASE WHEN v_new ? v_field THEN v_new -> v_field ELSE NULL END;

      IF (TG_TABLE_NAME = 'post_training_surveys'
          AND v_field IN ('fatigue', 'mood', 'enjoyment', 'belonging', 'satisfaction', 'feedback_note', 'token'))
         OR (TG_TABLE_NAME = 'players'
          AND (v_field ILIKE '%phone%' OR v_field ILIKE '%telephone%' OR v_field ILIKE '%email%'))
      THEN
        v_old_value := CASE WHEN v_old_data IS NOT NULL THEN to_jsonb('[zmieniono]'::text) ELSE NULL END;
        v_new_value := CASE WHEN v_new_data IS NOT NULL THEN to_jsonb('[zmieniono]'::text) ELSE NULL END;
      END IF;

      IF v_old_data IS NOT NULL THEN
        v_old_data := v_old_data || jsonb_build_object(v_field, v_old_value);
      END IF;
      IF v_new_data IS NOT NULL THEN
        v_new_data := v_new_data || jsonb_build_object(v_field, v_new_value);
      END IF;
    END LOOP;

    INSERT INTO public.audit_logs (
      club_id, user_id, table_name, record_id, action,
      old_data, new_data, changed_fields, actor_role, created_at
    ) VALUES (
      v_club_id, auth.uid(), TG_TABLE_NAME, v_record_id, TG_OP,
      v_old_data, v_new_data, v_changed_fields,
      public.get_auth_role()::text, now()
    );
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE;
    RAISE WARNING 'Nie udało się zapisać audytu dla %.% (%), SQLSTATE %',
      TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP, v_sqlstate;
  END;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.audit_business_record_change() IS
  'Zapisuje wyłącznie istotne różnice; pomija tabele bez kolumny id, redaguje odpowiedzi i tokeny ankiet oraz dane kontaktowe zawodników, a błąd audytu nie przerywa operacji źródłowej.';

DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'players', 'teams', 'team_coaches', 'profiles', 'clubs',
    'club_training_settings', 'club_fields', 'seasons', 'player_team_history',
    'training_reviewers', 'exercises', 'session_plan_outcomes',
    'training_cycles', 'training_cycle_weeks'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I',
      'audit_' || v_table || '_changes', v_table);
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.audit_business_record_change()',
      'audit_' || v_table || '_changes', v_table
    );
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS audit_post_training_surveys_changes ON public.post_training_surveys;
CREATE TRIGGER audit_post_training_surveys_changes
AFTER INSERT OR DELETE ON public.post_training_surveys
FOR EACH ROW EXECUTE FUNCTION public.audit_business_record_change();

DROP TRIGGER IF EXISTS audit_session_plans_changes ON public.session_plans;
DROP TRIGGER IF EXISTS audit_session_plans_update_changes ON public.session_plans;

CREATE TRIGGER audit_session_plans_changes
AFTER INSERT OR DELETE ON public.session_plans
FOR EACH ROW EXECUTE FUNCTION public.audit_business_record_change();

CREATE TRIGGER audit_session_plans_update_changes
AFTER UPDATE ON public.session_plans
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.goal IS DISTINCT FROM NEW.goal)
EXECUTE FUNCTION public.audit_business_record_change();

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_id_desc
  ON public.audit_logs (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_club_created_at_desc
  ON public.audit_logs (club_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_table_created_at_desc
  ON public.audit_logs (table_name, created_at DESC);

CREATE OR REPLACE VIEW public.audit_logs_with_context
WITH (security_invoker = true)
AS
SELECT
  logs.id,
  logs.club_id,
  clubs.name AS club_name,
  logs.user_id,
  profiles.full_name AS author_name,
  profiles.email AS author_email,
  logs.actor_role,
  logs.table_name,
  logs.record_id,
  logs.action,
  logs.old_data,
  logs.new_data,
  logs.changed_fields,
  logs.created_at
FROM public.audit_logs AS logs
LEFT JOIN public.clubs AS clubs ON clubs.id = logs.club_id
LEFT JOIN public.profiles AS profiles ON profiles.id = logs.user_id;

GRANT SELECT ON public.audit_logs_with_context TO authenticated;