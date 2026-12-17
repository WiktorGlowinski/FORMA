CREATE TYPE public.training_program_profile AS ENUM ('standard', 'pzpn');
CREATE TYPE public.session_plan_part AS ENUM ('wstepna', 'glowna', 'koncowa');
CREATE TYPE public.session_plan_status AS ENUM ('draft', 'ready');
CREATE TYPE public.plan_goal_outcome AS ENUM ('yes', 'partly', 'no');
CREATE TYPE public.exercise_visibility AS ENUM ('club', 'private');

CREATE TABLE public.club_training_settings (
  club_id uuid PRIMARY KEY REFERENCES public.clubs(id) ON DELETE CASCADE,
  program_profile public.training_program_profile NOT NULL DEFAULT 'standard',
  session_plans_enabled boolean NOT NULL DEFAULT true,
  cycle_plans_enabled boolean NOT NULL DEFAULT true,
  ai_plan_builder_enabled boolean NOT NULL DEFAULT false,
  kids_survey_topic_enabled boolean NOT NULL DEFAULT false,
  min_game_share_kids smallint NOT NULL DEFAULT 50
    CHECK (min_game_share_kids BETWEEN 0 AND 100),
  min_final_game_minutes smallint NOT NULL DEFAULT 20
    CHECK (min_final_game_minutes BETWEEN 0 AND 60),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  description text CHECK (char_length(description) <= 2000),
  organization text CHECK (char_length(organization) <= 1000),
  coaching_points text CHECK (char_length(coaching_points) <= 1000),
  equipment text CHECK (char_length(equipment) <= 300),
  default_duration_min smallint CHECK (default_duration_min BETWEEN 1 AND 120),
  age_groups text[] NOT NULL DEFAULT '{}',
  themes text[] NOT NULL DEFAULT '{}',
  visibility public.exercise_visibility NOT NULL DEFAULT 'club',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.training_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on >= starts_on),
  goals text CHECK (char_length(goals) <= 2000),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.training_cycle_weeks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.training_cycles(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  theme text NOT NULL CHECK (char_length(theme) BETWEEN 2 AND 200),
  UNIQUE (cycle_id, week_start)
);

CREATE TABLE public.session_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  training_id uuid UNIQUE REFERENCES public.trainings(id) ON DELETE CASCADE,
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  cycle_id uuid REFERENCES public.training_cycles(id) ON DELETE SET NULL,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  template_name text CHECK (char_length(template_name) <= 120),
  goal text CHECK (char_length(goal) <= 500),
  equipment text CHECK (char_length(equipment) <= 500),
  notes text CHECK (char_length(notes) <= 2000),
  status public.session_plan_status NOT NULL DEFAULT 'draft',
  ready_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_plans_template_mode_check
    CHECK ((training_id IS NULL) = (template_name IS NOT NULL)),
  CONSTRAINT session_plans_ready_at_check
    CHECK ((status = 'ready') = (ready_at IS NOT NULL))
);

CREATE TABLE public.session_plan_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.session_plans(id) ON DELETE CASCADE,
  part public.session_plan_part NOT NULL,
  position smallint NOT NULL CHECK (position >= 0),
  exercise_id uuid REFERENCES public.exercises(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  duration_min smallint CHECK (duration_min BETWEEN 1 AND 120),
  description text CHECK (char_length(description) <= 2000),
  organization text CHECK (char_length(organization) <= 1000),
  coaching_points text CHECK (char_length(coaching_points) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_plan_blocks_position_unique
    UNIQUE (plan_id, part, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE public.session_plan_outcomes (
  plan_id uuid PRIMARY KEY REFERENCES public.session_plans(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  coach_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  goal_outcome public.plan_goal_outcome NOT NULL,
  note text CHECK (char_length(note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX exercises_club_idx
  ON public.exercises (club_id) WHERE archived_at IS NULL;
CREATE INDEX session_plans_club_template_idx
  ON public.session_plans (club_id) WHERE training_id IS NULL;
CREATE INDEX session_plans_club_status_idx
  ON public.session_plans (club_id, status);
CREATE INDEX session_plan_blocks_plan_idx
  ON public.session_plan_blocks (plan_id, part, position);
CREATE INDEX training_cycles_club_team_idx
  ON public.training_cycles (club_id, team_id);
CREATE INDEX training_cycle_weeks_club_cycle_idx
  ON public.training_cycle_weeks (club_id, cycle_id);

CREATE OR REPLACE FUNCTION public.enforce_user_authorship()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_value uuid;
  new_value uuid;
  column_name text := TG_ARGV[0];
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW := jsonb_populate_record(NEW, jsonb_build_object(column_name, auth.uid()));
    RETURN NEW;
  END IF;

  old_value := (to_jsonb(OLD) ->> column_name)::uuid;
  new_value := (to_jsonb(NEW) ->> column_name)::uuid;

  IF new_value IS DISTINCT FROM old_value THEN
    IF new_value IS NULL
      AND old_value IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = old_value)
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION '% jest niezmienne po utworzeniu rekordu', column_name
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_club_training_settings_updated_by()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_session_plan_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  training_club_id uuid;
  training_team_id uuid;
  cycle_club_id uuid;
  cycle_team_id uuid;
  team_club_id uuid;
BEGIN
  IF NEW.training_id IS NOT NULL THEN
    SELECT t.club_id, t.team_id
    INTO training_club_id, training_team_id
    FROM public.trainings t
    WHERE t.id = NEW.training_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Nie znaleziono treningu dla konspektu'
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    NEW.club_id := training_club_id;
    NEW.team_id := training_team_id;
  ELSIF NEW.team_id IS NOT NULL THEN
    SELECT t.club_id
    INTO team_club_id
    FROM public.teams t
    WHERE t.id = NEW.team_id;

    IF NOT FOUND OR team_club_id IS DISTINCT FROM NEW.club_id THEN
      RAISE EXCEPTION 'Drużyna szablonu musi należeć do klubu konspektu'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.cycle_id IS NOT NULL THEN
    SELECT c.club_id, c.team_id
    INTO cycle_club_id, cycle_team_id
    FROM public.training_cycles c
    WHERE c.id = NEW.cycle_id;

    IF NOT FOUND
      OR cycle_club_id IS DISTINCT FROM NEW.club_id
      OR cycle_team_id IS DISTINCT FROM NEW.team_id
    THEN
      RAISE EXCEPTION 'Plan cyklu musi należeć do tej samej drużyny i klubu'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_session_plan_child_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  plan_club_id uuid;
  plan_training_id uuid;
  exercise_club_id uuid;
  exercise_visibility public.exercise_visibility;
  exercise_author_id uuid;
BEGIN
  SELECT sp.club_id, sp.training_id
  INTO plan_club_id, plan_training_id
  FROM public.session_plans sp
  WHERE sp.id = NEW.plan_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono konspektu'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  NEW.club_id := plan_club_id;

  IF TG_TABLE_NAME = 'session_plan_outcomes' AND plan_training_id IS NULL THEN
    RAISE EXCEPTION 'Nie można zapisać wyniku celu dla szablonu'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_TABLE_NAME = 'session_plan_blocks' THEN
    IF NEW.exercise_id IS NOT NULL THEN
      SELECT e.club_id, e.visibility, e.author_id
      INTO exercise_club_id, exercise_visibility, exercise_author_id
      FROM public.exercises e
      WHERE e.id = NEW.exercise_id;

      IF NOT FOUND OR exercise_club_id IS DISTINCT FROM plan_club_id THEN
        RAISE EXCEPTION 'Ćwiczenie musi należeć do tego samego klubu co konspekt'
          USING ERRCODE = 'check_violation';
      END IF;

      IF exercise_visibility = 'private' AND exercise_author_id IS DISTINCT FROM auth.uid() THEN
        NEW.exercise_id := NULL;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_training_cycle_team_club()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  team_club_id uuid;
BEGIN
  SELECT t.club_id
  INTO team_club_id
  FROM public.teams t
  WHERE t.id = NEW.team_id;

  IF NOT FOUND OR team_club_id IS DISTINCT FROM NEW.club_id THEN
    RAISE EXCEPTION 'Drużyna cyklu musi należeć do wskazanego klubu'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_training_cycle_week_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cycle_club_id uuid;
BEGIN
  SELECT c.club_id
  INTO cycle_club_id
  FROM public.training_cycles c
  WHERE c.id = NEW.cycle_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono planu cyklu dla tygodnia'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  NEW.club_id := cycle_club_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_edit_session_plan(check_plan_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.session_plans sp
    WHERE sp.id = check_plan_id
      AND sp.club_id = public.get_auth_club_id()
      AND (
        (
          sp.training_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.trainings t
            WHERE t.id = sp.training_id
              AND t.lead_coach_id = auth.uid()
          )
          AND public.is_coach_of_training(sp.training_id)
        )
        OR (
          sp.training_id IS NULL
          AND (
            sp.author_id = auth.uid()
            OR public.get_auth_role() IN ('club_admin', 'coordinator')
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.save_session_plan(p_plan jsonb, p_blocks jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  plan_training_id uuid;
  saved_plan_id uuid;
BEGIN
  IF auth.uid() IS NULL OR public.get_auth_club_id() IS NULL THEN
    RAISE EXCEPTION 'Brak aktywnego profilu klubu'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_blocks) IS DISTINCT FROM 'array'
  THEN
    RAISE EXCEPTION 'Nieprawidłowy format konspektu lub bloków'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF jsonb_array_length(p_blocks) > 30 THEN
    RAISE EXCEPTION 'Konspekt może zawierać maksymalnie 30 bloków'
      USING ERRCODE = 'check_violation';
  END IF;

  plan_training_id := (p_plan ->> 'training_id')::uuid;

  IF plan_training_id IS NULL THEN
    RAISE EXCEPTION 'Konspekt musi wskazywać trening'
      USING ERRCODE = 'not_null_violation';
  END IF;

  INSERT INTO public.session_plans (
    club_id,
    training_id,
    author_id,
    goal,
    equipment,
    notes,
    status,
    ready_at
  )
  VALUES (
    public.get_auth_club_id(),
    plan_training_id,
    auth.uid(),
    p_plan ->> 'goal',
    p_plan ->> 'equipment',
    p_plan ->> 'notes',
    'draft',
    NULL
  )
  ON CONFLICT (training_id) DO UPDATE
  SET goal = EXCLUDED.goal,
      equipment = EXCLUDED.equipment,
      notes = EXCLUDED.notes
  RETURNING id INTO saved_plan_id;

  DELETE FROM public.session_plan_blocks
  WHERE plan_id = saved_plan_id
    AND club_id = public.get_auth_club_id();

  INSERT INTO public.session_plan_blocks (
    club_id,
    plan_id,
    part,
    position,
    exercise_id,
    title,
    duration_min,
    description,
    organization,
    coaching_points
  )
  SELECT
    public.get_auth_club_id(),
    saved_plan_id,
    (block ->> 'part')::public.session_plan_part,
    (block ->> 'position')::smallint,
    NULLIF(block ->> 'exercise_id', '')::uuid,
    block ->> 'title',
    NULLIF(block ->> 'duration_min', '')::smallint,
    block ->> 'description',
    block ->> 'organization',
    block ->> 'coaching_points'
  FROM jsonb_array_elements(p_blocks) AS block;

  RETURN saved_plan_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_session_plan_template(p_plan jsonb, p_blocks jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  template_id uuid;
  saved_template_id uuid;
BEGIN
  IF auth.uid() IS NULL OR public.get_auth_club_id() IS NULL THEN
    RAISE EXCEPTION 'Brak aktywnego profilu klubu'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_blocks) IS DISTINCT FROM 'array'
  THEN
    RAISE EXCEPTION 'Nieprawidłowy format szablonu lub bloków'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF jsonb_array_length(p_blocks) > 30 THEN
    RAISE EXCEPTION 'Szablon może zawierać maksymalnie 30 bloków'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NULLIF(p_plan ->> 'template_name', '') IS NULL THEN
    RAISE EXCEPTION 'Nazwa szablonu jest wymagana'
      USING ERRCODE = 'not_null_violation';
  END IF;

  IF NULLIF(p_plan ->> 'id', '') IS NOT NULL THEN
    template_id := (p_plan ->> 'id')::uuid;

    UPDATE public.session_plans
    SET template_name = p_plan ->> 'template_name',
        goal = p_plan ->> 'goal',
        equipment = p_plan ->> 'equipment',
        notes = p_plan ->> 'notes'
    WHERE id = template_id
      AND training_id IS NULL
      AND club_id = public.get_auth_club_id()
    RETURNING id INTO saved_template_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Nie znaleziono szablonu lub brak uprawnień'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSE
    INSERT INTO public.session_plans (
      club_id,
      author_id,
      template_name,
      goal,
      equipment,
      notes
    )
    VALUES (
      public.get_auth_club_id(),
      auth.uid(),
      p_plan ->> 'template_name',
      p_plan ->> 'goal',
      p_plan ->> 'equipment',
      p_plan ->> 'notes'
    )
    RETURNING id INTO saved_template_id;
  END IF;

  DELETE FROM public.session_plan_blocks
  WHERE plan_id = saved_template_id
    AND club_id = public.get_auth_club_id();

  INSERT INTO public.session_plan_blocks (
    club_id,
    plan_id,
    part,
    position,
    exercise_id,
    title,
    duration_min,
    description,
    organization,
    coaching_points
  )
  SELECT
    public.get_auth_club_id(),
    saved_template_id,
    (block ->> 'part')::public.session_plan_part,
    (block ->> 'position')::smallint,
    NULLIF(block ->> 'exercise_id', '')::uuid,
    block ->> 'title',
    NULLIF(block ->> 'duration_min', '')::smallint,
    block ->> 'description',
    block ->> 'organization',
    block ->> 'coaching_points'
  FROM jsonb_array_elements(p_blocks) AS block;

  RETURN saved_template_id;
END;
$$;

CREATE TRIGGER tr_club_training_settings_updated_at
  BEFORE UPDATE ON public.club_training_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_exercises_updated_at
  BEFORE UPDATE ON public.exercises
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_training_cycles_updated_at
  BEFORE UPDATE ON public.training_cycles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_session_plans_updated_at
  BEFORE UPDATE ON public.session_plans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_session_plan_blocks_updated_at
  BEFORE UPDATE ON public.session_plan_blocks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_session_plan_outcomes_updated_at
  BEFORE UPDATE ON public.session_plan_outcomes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER tr_club_training_settings_updated_by
  BEFORE INSERT OR UPDATE ON public.club_training_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_club_training_settings_updated_by();
CREATE TRIGGER tr_exercises_author_id
  BEFORE INSERT OR UPDATE ON public.exercises
  FOR EACH ROW EXECUTE FUNCTION public.enforce_user_authorship('author_id');
CREATE TRIGGER tr_session_plans_author_id
  BEFORE INSERT OR UPDATE ON public.session_plans
  FOR EACH ROW EXECUTE FUNCTION public.enforce_user_authorship('author_id');
CREATE TRIGGER tr_session_plan_outcomes_coach_id
  BEFORE INSERT OR UPDATE ON public.session_plan_outcomes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_user_authorship('coach_id');

CREATE TRIGGER tr_session_plans_scope
  BEFORE INSERT OR UPDATE ON public.session_plans
  FOR EACH ROW EXECUTE FUNCTION public.enforce_session_plan_scope();
CREATE TRIGGER tr_session_plan_blocks_scope
  BEFORE INSERT OR UPDATE ON public.session_plan_blocks
  FOR EACH ROW EXECUTE FUNCTION public.enforce_session_plan_child_scope();
CREATE TRIGGER tr_session_plan_outcomes_scope
  BEFORE INSERT OR UPDATE ON public.session_plan_outcomes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_session_plan_child_scope();
CREATE TRIGGER tr_training_cycles_team_club
  BEFORE INSERT OR UPDATE ON public.training_cycles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_training_cycle_team_club();
CREATE TRIGGER tr_training_cycle_weeks_scope
  BEFORE INSERT OR UPDATE ON public.training_cycle_weeks
  FOR EACH ROW EXECUTE FUNCTION public.enforce_training_cycle_week_scope();

ALTER TABLE public.club_training_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_cycle_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_plan_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_plan_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Club staff read training settings"
  ON public.club_training_settings FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Club admin writes training settings"
  ON public.club_training_settings FOR ALL TO authenticated
  USING (
    club_id = public.get_auth_club_id()
    AND public.get_auth_role() = 'club_admin'
  )
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND public.get_auth_role() = 'club_admin'
  );

CREATE POLICY "Club staff read exercises"
  ON public.exercises FOR SELECT TO authenticated
  USING (
    club_id = public.get_auth_club_id()
    AND (visibility = 'club' OR author_id = auth.uid())
  );
CREATE POLICY "Club staff create exercises"
  ON public.exercises FOR INSERT TO authenticated
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND author_id = auth.uid()
  );
CREATE POLICY "Author or coordinator edits exercises"
  ON public.exercises FOR UPDATE TO authenticated
  USING (
    club_id = public.get_auth_club_id()
    AND (
      author_id = auth.uid()
      OR public.get_auth_role() IN ('club_admin', 'coordinator')
    )
  )
  WITH CHECK (club_id = public.get_auth_club_id());

CREATE POLICY "Club staff read session plans"
  ON public.session_plans FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Coach creates session plans"
  ON public.session_plans FOR INSERT TO authenticated
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND author_id = auth.uid()
    AND (
      (
        training_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.trainings t
          WHERE t.id = training_id
            AND t.lead_coach_id = auth.uid()
        )
        AND public.is_coach_of_training(training_id)
      )
      OR (
        training_id IS NULL
        AND public.get_auth_role() IN ('coach', 'coordinator', 'club_admin')
      )
    )
  );
CREATE POLICY "Editor updates session plans"
  ON public.session_plans FOR UPDATE TO authenticated
  USING (public.can_edit_session_plan(id))
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND public.can_edit_session_plan(id)
  );
CREATE POLICY "Editor deletes session plans"
  ON public.session_plans FOR DELETE TO authenticated
  USING (public.can_edit_session_plan(id));

CREATE POLICY "Club staff read plan blocks"
  ON public.session_plan_blocks FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Editor writes plan blocks"
  ON public.session_plan_blocks FOR ALL TO authenticated
  USING (
    club_id = public.get_auth_club_id()
    AND public.can_edit_session_plan(plan_id)
  )
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND public.can_edit_session_plan(plan_id)
  );

CREATE POLICY "Club staff read plan outcomes"
  ON public.session_plan_outcomes FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Training coach writes plan outcomes"
  ON public.session_plan_outcomes FOR ALL TO authenticated
  USING (
    club_id = public.get_auth_club_id()
    AND public.can_edit_session_plan(plan_id)
  )
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND public.can_edit_session_plan(plan_id)
    AND coach_id = auth.uid()
  );

CREATE POLICY "Club staff read cycles"
  ON public.training_cycles FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Planners write cycles"
  ON public.training_cycles FOR ALL TO authenticated
  USING (
    club_id = public.get_auth_club_id()
    AND (
      public.get_auth_role() IN ('club_admin', 'coordinator')
      OR (
        public.get_auth_role() = 'coach'
        AND public.is_coach_of_team(team_id)
      )
    )
  )
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND (
      public.get_auth_role() IN ('club_admin', 'coordinator')
      OR (
        public.get_auth_role() = 'coach'
        AND public.is_coach_of_team(team_id)
      )
    )
  );

CREATE POLICY "Club staff read cycle weeks"
  ON public.training_cycle_weeks FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Planners write cycle weeks"
  ON public.training_cycle_weeks FOR ALL TO authenticated
  USING (
    club_id = public.get_auth_club_id()
    AND EXISTS (
      SELECT 1
      FROM public.training_cycles c
      WHERE c.id = training_cycle_weeks.cycle_id
        AND c.club_id = training_cycle_weeks.club_id
        AND (
          public.get_auth_role() IN ('club_admin', 'coordinator')
          OR (
            public.get_auth_role() = 'coach'
            AND public.is_coach_of_team(c.team_id)
          )
        )
    )
  )
  WITH CHECK (
    club_id = public.get_auth_club_id()
    AND EXISTS (
      SELECT 1
      FROM public.training_cycles c
      WHERE c.id = training_cycle_weeks.cycle_id
        AND c.club_id = training_cycle_weeks.club_id
        AND (
          public.get_auth_role() IN ('club_admin', 'coordinator')
          OR (
            public.get_auth_role() = 'coach'
            AND public.is_coach_of_team(c.team_id)
          )
        )
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.club_training_settings,
     public.exercises,
     public.training_cycles,
     public.training_cycle_weeks,
     public.session_plans,
     public.session_plan_blocks,
     public.session_plan_outcomes
  TO authenticated, service_role;
REVOKE ALL
  ON public.club_training_settings,
     public.exercises,
     public.training_cycles,
     public.training_cycle_weeks,
     public.session_plans,
     public.session_plan_blocks,
     public.session_plan_outcomes
  FROM anon;

REVOKE ALL ON FUNCTION public.enforce_user_authorship() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_session_plan_scope() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_session_plan_child_scope() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_training_cycle_team_club() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_training_cycle_week_scope() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_club_training_settings_updated_by() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_edit_session_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_edit_session_plan(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_session_plan(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_session_plan(jsonb, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_session_plan_template(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_session_plan_template(jsonb, jsonb) TO authenticated, service_role;